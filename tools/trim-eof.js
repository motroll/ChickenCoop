const fs=require('fs'); for(const p of ['assets/scripts/DailyView.ts','assets/scripts/Game.ts','assets/scripts/Hud.ts']){let s=fs.readFileSync(p,'utf8').replace(/\s+$/,'\n');fs.writeFileSync(p,s)}
