import { Button, Component, Graphics, instantiate, Label, Layers, Node, Prefab, resources, Sprite, SpriteFrame, UITransform } from 'cc';

// 已直接绑定控件的页面不能退回空节点，也不能覆盖编辑器布局。
const boundScreens = ['Daily', 'Login', 'Coin', 'World', 'Board', 'Hud', 'Cockfight', 'Panels', 'Growth', 'Workshop', 'Album', 'Shortcuts', 'Errand', 'Atlas', 'Estate', 'Arena', 'Adventure', 'Life', 'Report', 'Pass', 'Legacy', 'Sneak', 'VillageMap'];
const splitPieces = ['AdventureBattleSkills', 'AlbumFarmBook', 'AlbumFarmAccount', 'AlbumRaidVista', 'ArenaRosterBook', 'ArenaDuel', 'GrowthPerkDraft', 'GrowthHomecoming', 'EstateBoardPanel', 'PanelsQuote', 'PanelsEncounterBoard'];
// Modal roots stay active in their prefab files so Cocos Creator can preview
// the authored layout. Runtime mounts still start hidden until the owning view
// explicitly opens them.
const runtimeHiddenRoots = new Set(['Album', 'Arena', 'Atlas', 'Cockfight', 'Daily', 'Errand', 'Estate', 'Growth', 'Legacy', 'Life', 'Report', 'Sneak', 'VillageMap', 'Workshop']);
const requiredPrefabs = [...boundScreens, ...splitPieces];
const splitChildren: Record<string, Array<[string, string, string?]>> = {
    Album: [['AlbumFarmBook', 'FarmBook', 'NoticeBoard/AlbumFarmBookPage'], ['AlbumFarmAccount', 'FarmAccount', 'NoticeBoard/AlbumFarmAccountPage'], ['AlbumRaidVista', 'RaidVista', 'NoticeBoard/AlbumRaidPage']],
    Arena: [['ArenaRosterBook', 'RosterBook', 'ArenaRoster'], ['ArenaDuel', 'Duel', 'ArenaFilm']],
    Growth: [['GrowthPerkDraft', 'PerkDraft'], ['GrowthHomecoming', 'Homecoming']],
    Adventure: [['AdventureBattleSkills', 'BattleSkills', 'AdventureHUDLayer']],
    Panels: [['PanelsQuote', 'Quote', 'ConfirmPurchase']],
};

export function uiChild(root: Node, path: string): Node {
    const node = root.getChildByPath(path);
    if (!node) throw new Error(`[PrefabUI] 缺少节点 ${root.name}/${path}`);
    return node;
}

export function uiPart<T extends Component>(root: Node, path: string, type: new () => T): T {
    const node = path ? uiChild(root, path) : root;
    const part = node.getComponent(type);
    if (!part) throw new Error(`[PrefabUI] ${root.name}/${path} 缺少组件 ${type.name}`);
    return part;
}

/** Authored nodes are the layout source of truth; runtime nodes are fallbacks. */
export function isPrefabNode(node: Node | null | undefined): boolean {
    if (!node) return false;
    // Cocos 3.8 keeps PrefabInfo on instantiated nodes.  The two fields are
    // intentionally checked together because older preview builds exposed
    // `_prefab` while newer editor builds may expose the public-ish alias.
    const n = node as any;
    return !!(n._prefab || n._prefabInfo || n.__prefab);
}

/**
 * Apply a fallback position to runtime nodes and repair unpositioned authored slots.
 * Several imported prefabs contain dynamic Label/Button slots at the default origin.
 * The view code still supplies their intended local coordinates; skipping those writes
 * just because the node came from a prefab made every such slot stack at (0, 0).
 * A deliberately authored non-zero position always remains the source of truth.
 */
const runtimePositioned = new WeakSet<Node>();
export function placeRuntime(node: Node, x: number, y: number, z = 0): Node {
    const authored = isPrefabNode(node);
    const unpositioned = Math.abs(node.position.x) < 1e-6 && Math.abs(node.position.y) < 1e-6;
    if (!authored || runtimePositioned.has(node) || (unpositioned && (Math.abs(x) > 1e-6 || Math.abs(y) > 1e-6))) {
        node.setPosition(x, y, z);
        runtimePositioned.add(node);
    }
    return node;
}

/** Resize only fallback nodes.  A designer-authored UITransform is editable
 * in Cocos and must not be replaced by the old runtime default dimensions. */
export function sizeRuntime(node: Node, width: number, height: number): Node {
    if (!isPrefabNode(node)) node.getComponent(UITransform)?.setContentSize(width, height);
    return node;
}

/**
 * Return an editable Graphics slot without ever putting two renderable
 * components on the same node.  Older runtime helpers blindly called
 * addComponent(Graphics) on Sprite-backed prefab nodes, which produced the
 * Cocos warning "already have one" and left the overlay missing.
 */
export function runtimeGraphics(node: Node): Graphics {
    const current = node.getComponent(Graphics);
    if (current) return current;
    if (node.getComponent(Sprite) || node.getComponent(Label)) {
        const child = node.getChildByName('__RuntimeGraphics') || new Node('__RuntimeGraphics');
        if (!child.parent) {
            child.layer = node.layer;
            node.addChild(child);
        }
        return child.getComponent(Graphics) || child.addComponent(Graphics);
    }
    return node.addComponent(Graphics);
}

export function uiClick(root: Node, path: string, callback: () => void): Node {
    const { node } = uiPart(root, path, Button);
    node.on(Button.EventType.CLICK, callback);
    return node;
}

export class PrefabUI {
    private static prefabs = new Map<string, Prefab>();
    private static skins = new Map<string, SpriteFrame>();
    private static loading: Promise<void> | null = null;
    private static ready = false;

    static preload(): Promise<void> {
        if (this.ready) return Promise.resolve();
        if (this.loading) return this.loading;
        this.loading = new Promise((resolve, reject) => {
            // Complete screens stay at prefabs/ui; functional modules are kept
            // in prefabs/ui/modules so the editor top level is readable. Load
            // both explicitly instead of relying on whether the current Cocos
            // build treats loadDir as recursive.
            const folders = ['prefabs/ui', 'prefabs/ui/modules'];
            const loaded: Prefab[] = [];
            const next = (index: number) => {
                if (index >= folders.length) {
                    for (const asset of loaded) this.prefabs.set(asset.name, asset);
                    const missing = requiredPrefabs.filter(name => !this.prefabs.has(name));
                    if (missing.length) {
                        this.loading = null;
                        reject(new Error(`[PrefabUI] 缺少资源：${missing.join(', ')}`));
                        return;
                    }
                    // Button skins are separate SpriteFrame assets.  Load them
                    // before views are constructed so a prefab-backed button
                    // can switch between the three product-wide roles without
                    // flashing the old orange skin first.  A missing optional
                    // skin must not prevent the game from starting.
                    const names = ['button', 'jade', 'ink', 'flat'];
                    let i = 0;
                    const loadSkin = () => {
                        if (i >= names.length) { this.ready = true; resolve(); return; }
                        const name = names[i++];
                        resources.load(`prefabs/skins/${name}/spriteFrame`, SpriteFrame, (frameErr, frame) => {
                            if (!frameErr && frame) this.skins.set(name, frame);
                            else resources.load(`prefabs/skins/${name}`, SpriteFrame, (_err, fallback) => {
                                if (fallback) this.skins.set(name, fallback);
                                loadSkin();
                            });
                            if (!frameErr && frame) loadSkin();
                        });
                    };
                    loadSkin();
                    return;
                }
                resources.loadDir(folders[index], Prefab, (err, assets) => {
                    if (err) {
                        this.loading = null;
                        reject(err);
                        return;
                    }
                    loaded.push(...(assets || []));
                    next(index + 1);
                });
            };
            next(0);
        });
        return this.loading;
    }

    static isReady() { return this.ready; }

    static skin(name: string): SpriteFrame | null {
        return this.skins.get(name) || null;
    }

    /** 从预制体实例化页面根节点。fallback 仅用于编辑器未完成资源导入的恢复路径。 */
    static mount(parent: Node | null, name: string, width = 1280, height = 720): Node {
        // `Node.prefab` is only a legacy placeholder.  It used to contain a
        // copied Panels hierarchy, so every missing dynamic slot (LoginDot,
        // TutorialHand, Tips, etc.) instantiated a second complete panel.
        // Dynamic slots must always be empty nodes; the authored screen
        // prefab remains the only source of static UI.
        if (name === 'Node') {
            const root = new Node('Node');
            root.layer = parent?.layer ?? Layers.Enum.UI_2D;
            const transform = root.addComponent(UITransform);
            transform.setContentSize(width, height);
            transform.setAnchorPoint(0.5, 0.5);
            if (parent) parent.addChild(root);
            return root;
        }
        const prefab = this.prefabs.get(name);
        if (prefab) {
            const root = instantiate(prefab);
            root.name = name;
            if (runtimeHiddenRoots.has(name)) root.active = false;
            for (const [pieceName, alias, parentPath] of splitChildren[name] || []) {
                const piece = this.prefabs.get(pieceName);
                const target = parentPath ? root.getChildByPath(parentPath) : root;
                if (!piece || !target || target.getChildByName(alias)) continue;
                const child = instantiate(piece);
                child.name = alias;
                target.addChild(child);
            }
            if (boundScreens.includes(name)) {
                if (parent) parent.addChild(root);
                return root;
            }
            // Legacy roots still have separate preview children.
            const editorPreview = root.getChildByName('__EditorPreview');
            if (editorPreview) editorPreview.active = false;
            root.layer = parent?.layer ?? Layers.Enum.UI_2D;
            if (parent) parent.addChild(root);
            const transform = root.getComponent(UITransform);
            if (transform) transform.setContentSize(width, height);
            return root;
        }
        if (boundScreens.includes(name) || splitPieces.includes(name)) throw new Error(`[PrefabUI] ${name}.prefab 尚未加载`);
        // Cocos 首次导入资源时可能还没完成刷新；不要让运行时直接崩溃，但显式提示。
        if (name !== 'Node') console.warn(`[PrefabUI] ${name}.prefab 尚未加载，使用临时根节点。请在 Cocos 资源面板等待导入完成。`);
        const root = new Node(name);
        root.layer = Layers.Enum.UI_2D;
        const transform = root.addComponent(UITransform);
        transform.setContentSize(width, height);
        transform.setAnchorPoint(0.5, 0.5);
        if (parent) parent.addChild(root);
        return root;
    }

    static guide(root: Node, name: string): Node | null {
        return root.getChildByName(name) || null;
    }
}







