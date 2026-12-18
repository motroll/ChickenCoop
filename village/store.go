package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"os"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// A store is the durable home of the whole village. The file store keeps the
// single-JSON-document layout that the tests and local play rely on; the Mongo
// store gives every player one document so the neighbourhood can grow without
// rewriting the world on every action.
type store interface {
	load() (database, error)
	save(database) error
	close() error
}

type fileStore struct{ path string }

func (f fileStore) load() (database, error) { return loadFile(f.path) }
func (f fileStore) save(users database) error {
	return persist(f.path, users)
}
func (f fileStore) close() error { return nil }

type mongoStore struct {
	client *mongo.Client
	coll   *mongo.Collection
}

// openMongo connects, pings and prepares the players collection. A slow or
// missing mongod must fail loudly instead of silently falling back to a JSON
// file, otherwise two villages can start from different data.
func openMongo(uri, database string, timeout time.Duration) (*mongoStore, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	client, err := mongo.Connect(ctx, options.Client().ApplyURI(uri).SetServerSelectionTimeout(timeout))
	if err != nil {
		return nil, err
	}
	if err = client.Ping(ctx, nil); err != nil {
		_ = client.Disconnect(context.Background())
		return nil, err
	}
	m := &mongoStore{client: client, coll: client.Database(database).Collection("players")}
	// Neighbour paging, rankings and raids all look players up by farm id.
	if _, err = m.coll.Indexes().CreateOne(ctx, mongo.IndexModel{Keys: bson.D{{Key: "player.farm.id", Value: 1}}}); err != nil {
		_ = client.Disconnect(context.Background())
		return nil, err
	}
	return m, nil
}

func (m *mongoStore) load() (database, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	cur, err := m.coll.Find(ctx, bson.M{})
	if err != nil {
		return nil, err
	}
	defer cur.Close(ctx)
	users := database{}
	for cur.Next(ctx) {
		var doc struct {
			ID     string   `bson:"_id"`
			Player bson.Raw `bson:"player"`
		}
		if err = cur.Decode(&doc); err != nil {
			return nil, err
		}
		raw, err := bson.MarshalExtJSON(doc.Player, false, false)
		if err != nil {
			return nil, err
		}
		p := &Player{}
		if err = json.Unmarshal(raw, p); err != nil {
			return nil, err
		}
		users[doc.ID] = p
	}
	return users, cur.Err()
}

// save mirrors the file store: the whole world is replaced in one ordered
// batch, so a player removed from the working set also leaves the collection.
func (m *mongoStore) save(users database) error {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	models := make([]mongo.WriteModel, 0, len(users))
	keys := make([]string, 0, len(users))
	for key, p := range users {
		raw, err := json.Marshal(p)
		if err != nil {
			return err
		}
		doc := bson.D{}
		if err = bson.UnmarshalExtJSON(raw, false, &doc); err != nil {
			return err
		}
		keys = append(keys, key)
		models = append(models, mongo.NewReplaceOneModel().
			SetFilter(bson.M{"_id": key}).
			SetReplacement(bson.M{"_id": key, "player": doc}).
			SetUpsert(true))
	}
	if len(models) > 0 {
		if _, err := m.coll.BulkWrite(ctx, models, options.BulkWrite().SetOrdered(true)); err != nil {
			return err
		}
	}
	if len(keys) == 0 {
		_, err := m.coll.DeleteMany(ctx, bson.M{})
		return err
	}
	_, err := m.coll.DeleteMany(ctx, bson.M{"_id": bson.M{"$nin": keys}})
	return err
}

func (m *mongoStore) close() error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return m.client.Disconnect(ctx)
}

// openMongoServer loads the village from Mongo. The first run on an empty
// collection imports the old JSON file so existing yards keep their identity,
// receipts and neighbours.
func openMongoServer(uri, name, seed string, timeout time.Duration) (*server, error) {
	st, err := openMongo(uri, name, timeout)
	if err != nil {
		return nil, err
	}
	users, err := st.load()
	if err != nil {
		_ = st.close()
		return nil, err
	}
	if len(users) == 0 && seed != "" {
		imported, importErr := loadFile(seed)
		if importErr != nil && !errors.Is(importErr, os.ErrNotExist) {
			_ = st.close()
			return nil, importErr
		}
		if len(imported) > 0 {
			if err = st.save(imported); err != nil {
				_ = st.close()
				return nil, err
			}
			users = imported
			log.Printf("已从 %s 导入 %d 名玩家到 MongoDB", seed, len(imported))
		}
	}
	if err = validate(users); err != nil {
		_ = st.close()
		return nil, err
	}
	s := newServer()
	s.users, s.store = users, st
	return s, nil
}
