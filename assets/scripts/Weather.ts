export const WEATHER = [
    { key: 'sunny', name: '晴天' },
    { key: 'cloudy', name: '多云' },
    { key: 'rain', name: '阵雨' },
    { key: 'snow', name: '小雪' },
] as const;
export type WeatherKey = typeof WEATHER[number]['key'];
export const WEATHER_SECONDS = 45;
export function weatherAt(seconds: number) {
    return WEATHER[Math.floor(seconds / WEATHER_SECONDS) % WEATHER.length];
}
