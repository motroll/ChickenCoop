# add_play_button.py
with open('assets/scripts/Sfx.ts', 'r', encoding='utf-8') as f:
    content = f.read()

target = "    public playBuild(): void {"
replacement = """    /** 通用按钮/选择点击：清脆轻巧按键音 */
    public playButton(): void {
        this.playTone(600, 0.04, 'sine', 0.15, 800);
    }

    public playBuild(): void {"""

if target in content and "playButton" not in content:
    content = content.replace(target, replacement, 1)
    with open('assets/scripts/Sfx.ts', 'w', encoding='utf-8') as f:
        f.write(content)
    print("playButton added to Sfx.ts successfully!")
else:
    print("Already present or target not found.")
