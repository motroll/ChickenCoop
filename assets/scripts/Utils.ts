/**
 * 鸡舍塔防游戏 - 常用工具函数
 */

import { Color, Graphics } from 'cc';

export const TAU = Math.PI * 2;

export const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
export const rndi = (a: number, b: number): number => Math.floor(rnd(a, b + 1));
export const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);

export interface Point2D {
    x: number;
    y: number;
}

export const dist = (a: Point2D, b: Point2D): number => Math.hypot(a.x - b.x, a.y - b.y);

export const distSq = (a: Point2D, b: Point2D): number => {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
};

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function hexColor(hex: string, alpha = 1): Color {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = Math.round(clamp(alpha, 0, 1) * 255);
    return new Color(r, g, b, a);
}

export function rgba(hex: string, alpha: number): Color {
    return hexColor(hex, alpha);
}

export function formatTime(seconds: number): string {
    const s = Math.max(0, Math.floor(seconds));
    const m = Math.floor(s / 60);
    const remS = s % 60;
    return `${m}:${remS < 10 ? '0' : ''}${remS}`;
}

export function roundRect(g: Graphics, x: number, y: number, w: number, h: number, r: number): void {
    const rx = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    if (typeof (g as any).roundRect === 'function') {
        (g as any).roundRect(x, y, w, h, rx);
    } else {
        g.rect(x, y, w, h);
    }
}
