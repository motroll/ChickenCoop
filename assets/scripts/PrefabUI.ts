import { Button, Component, instantiate, Layers, Node, Prefab, resources, UITransform } from 'cc';

// 已直接绑定控件的页面不能退回空节点，也不能覆盖编辑器布局。
const boundScreens = ['Daily', 'Login', 'Coin', 'World', 'Board', 'Hud', 'Cockfight', 'Panels', 'Growth', 'Workshop', 'Album', 'Shortcuts', 'Errand', 'Atlas', 'Estate', 'Arena', 'Adventure', 'Life', 'Report', 'Pass', 'Legacy', 'Sneak', 'VillageMap'];
const splitPieces = ['AdventureBattleSkills', 'AlbumFarmBook', 'AlbumFarmAccount', 'AlbumRaidVista', 'ArenaRosterBook', 'ArenaDuel', 'GrowthPerkDraft', 'GrowthHomecoming', 'EstateBoardPanel', 'PanelsQuote', 'PanelsEncounterBoard'];
const requiredPrefabs = [...boundScreens, ...splitPieces];
const splitChildren: Record<string, Array<[string, string, string?]>> = {
    Album: [['AlbumFarmBook', 'FarmBook', 'NoticeBoard/AlbumPage_2'], ['AlbumFarmAccount', 'FarmAccount', 'NoticeBoard/AlbumPage_5'], ['AlbumRaidVista', 'RaidVista', 'NoticeBoard/AlbumPage_4']],
    Arena: [['ArenaRosterBook', 'RosterBook', 'ArenaRoster'], ['ArenaDuel', 'Duel', 'ArenaFilm']],
    Growth: [['GrowthPerkDraft', 'PerkDraft'], ['GrowthHomecoming', 'Homecoming']],
    Estate: [['EstateBoardPanel', 'EstateBoard']],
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

export function uiClick(root: Node, path: string, callback: () => void): Node {
    const { node } = uiPart(root, path, Button);
    node.on(Button.EventType.CLICK, callback);
    return node;
}

export class PrefabUI {
    private static prefabs = new Map<string, Prefab>();
    private static loading: Promise<void> | null = null;
    private static ready = false;

    static preload(): Promise<void> {
        if (this.ready) return Promise.resolve();
        if (this.loading) return this.loading;
        this.loading = new Promise((resolve, reject) => {
            resources.loadDir('prefabs/ui', Prefab, (err, assets) => {
                if (err) {
                    this.loading = null;
                    reject(err);
                    return;
                }
                for (const asset of assets || []) this.prefabs.set(asset.name, asset);
                const missing = requiredPrefabs.filter(name => !this.prefabs.has(name));
                if (missing.length) {
                    this.loading = null;
                    reject(new Error(`[PrefabUI] 缺少资源：${missing.join(', ')}`));
                    return;
                }
                this.ready = true;
                resolve();
            });
        });
        return this.loading;
    }

    static isReady() { return this.ready; }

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







