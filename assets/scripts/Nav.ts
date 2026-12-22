// Single place for meta systems. When the drawer is on, the yard bottom bar stops
// duplicating these entries and the 农场 tab in the left panel is the only entrance.
export const NAV = { drawer: true };
export type MenuKey = 'daily' | 'album' | 'workshop' | 'errand' | 'adventure' | 'life' | 'season' | 'cock' | 'atlas';
import type { Sim } from './Sim';
import { dailyStageUnlocked, farmAccess, firstChoiceComplete, seasonStageUnlocked, socialStageUnlocked, UNLOCK } from './Rookie';

// Keep the existing daily drawer entry focused on one action without touching Daily data.
export function dailyDrawerState(ready:number,got:number): string {
    if (ready>0) return '今天先做';
    return got>=3 ? '今日完成' : `${got}/3`;
}

// Show one future destination at a time so the drawer teaches the next step instead of listing every lock.
export const DRAWER_PROGRESSION: readonly MenuKey[] = ['workshop','adventure','life','season','cock'];
export function nextDrawerUnlock(isOpen:(key:MenuKey)=>boolean): MenuKey|undefined {
    return DRAWER_PROGRESSION.find(key=>!isOpen(key));
}


/** Entries that are allowed to exist in the drawer at this growth stage. */
export function drawerEntriesFor(s:Sim): MenuKey[] {
    const a=farmAccess(s), out:MenuKey[]=[];
    if (a >= UNLOCK.workshop) out.push('workshop');
    // The first choice is the hand-off from "put down towers" to the wider
    // growth layer. Before it, the next unlock is previewed in one line only.
    if (a >= UNLOCK.talents && firstChoiceComplete(s)) out.push('adventure','life','album');
    if (dailyStageUnlocked(s)) out.push('daily');
    if (a >= UNLOCK.season && seasonStageUnlocked(s)) out.push('season');
    if (socialStageUnlocked(s)) out.push('errand','cock');
    return out;
}
