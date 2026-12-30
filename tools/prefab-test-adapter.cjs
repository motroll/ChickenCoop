// Lightweight component adapter: read the shipped hierarchy rather than reconstructing a view in the test.
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '../assets/resources/prefabs/ui');
class Vec3 {
    constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}
    clone(){return new Vec3(this.x,this.y,this.z);}
}
class Color {
    constructor(r,g,b,a){Object.assign(this,{r,g,b,a});}
    clone(){return new Color(this.r,this.g,this.b,this.a);}
}
class Node {
    static EventType={ACTIVE_IN_HIERARCHY_CHANGED:'active'};
    constructor(name){
        this.name=name;this.active=true;this.children=[];this.events={};this.components=[];
        this.position=new Vec3();this.scale=new Vec3(1,1,1);
    }
    addChild(n){n.parent=this;this.children.push(n);}
    getComponent(T){return this.components.find(c=>c instanceof T) || null;}
    getChildByName(name){return this.children.find(n=>n.name===name);}
    getChildByPath(p){return p.split('/').reduce((n,k)=>n?.getChildByName(k),this);}
    on(k,f){this.events[k]=f;}
    click(){this.events.click();}
    setPosition(...args){this.position=new Vec3(...args);}
    setScale(...args){this.scale=new Vec3(...args);}
    find(name){
        if(this.name===name)return this;
        for(const child of this.children){const match=child.find(name);if(match)return match;}
    }
}
class Graphics {
    clear(){} fill(){} stroke(){} rect(){} roundRect(){} ellipse(){} circle(){} moveTo(){} lineTo(){} close(){}
}
class UITransform {setContentSize(width,height){this.contentSize={width,height};}}
class Button {static EventType={CLICK:'click'};}
const types={Node,Graphics,UITransform,Button,Color,Vec3,Sprite:class{},Label:class{},BlockInputEvents:class{},UIOpacity:class{}};
function inflate(data,index){
    const src=data[index], node=new Node(src._name);
    node.active=src._active;node.asset={data,index};
    node.position=Object.assign(new Vec3(),src._lpos);node.scale=Object.assign(new Vec3(),src._lscale);
    for(const ref of src._components){
        const c=data[ref.__id__], T=types[c.__type__.slice(3)];
        if(!T)continue;
        node.components.push(Object.assign(new T(),{node,string:c._string,spriteFrame:c._spriteFrame?.__uuid__,
            color:Object.assign(new Color(),c._color),contentSize:c._contentSize,fillRange:c._fillRange,fontSize:c._fontSize}));
    }
    for(const ref of src._children)node.addChild(inflate(data,ref.__id__));
    return node;
}
module.exports=async function setup(load){
    const resources={loadDir(key,type,cb){
        if(key!=='prefabs/ui' && key!=='prefabs/ui/modules')throw Error(key);
        const files=[];
        const base=key==='prefabs/ui/modules'?path.join(dir,'modules'):dir;
        const visit=folder=>fs.readdirSync(folder,{withFileTypes:true}).forEach(entry=>{
            const full=path.join(folder,entry.name);
            if(entry.isDirectory()) visit(full); else if(entry.name.endsWith('.prefab')) files.push(full);
        });
        visit(base);
        cb(null,files.map(full=>{
            const data=JSON.parse(fs.readFileSync(full));
            return {name:data[0]._name,asset:{data,index:data[0].data.__id__}};
        }));
    }};
    Object.assign(load('cc'),types,{resources,instantiate:src=>inflate(src.asset.data,src.asset.index),Layers:{Enum:{UI_2D:33554432}}});
    await load('./PrefabUI').PrefabUI.preload();
    return types;
};
