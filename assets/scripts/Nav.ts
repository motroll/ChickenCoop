// Single place for meta systems. When the drawer is on, the yard bottom bar stops
// duplicating these entries and the 农场 tab in the left panel is the only entrance.
export const NAV = { drawer: true };
export type MenuKey = 'daily' | 'album' | 'workshop' | 'errand' | 'adventure' | 'life' | 'season' | 'cock' | 'atlas';

// Keep the existing daily drawer entry focused on one action without touching Daily data.
export function dailyDrawerState(ready:number,got:number): string {
    if (ready>0) return '今天先做';
    return got>=3 ? '今日完成' : `${got}/3`;
}
