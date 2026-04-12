#!/bin/bash
# 动漫角色样本图片下载脚本
# 用于 buffalo_l 训练的图片集下载
# 使用方法：./download_samples.sh

set -e

SAMPLES_DIR="./samples"
mkdir -p "$SAMPLES_DIR"

echo "======================================"
echo "动漫角色样本图片下载脚本"
echo "======================================"
echo ""

# 计数器
SUCCESS=0
FAILED=0

# 下载函数 - 带重试机制
download_image() {
    local url="$1"
    local output="$2"
    local max_retry=3
    local retry=0

    while [ $retry -lt $max_retry ]; do
        if curl -sL --connect-timeout 10 --max-time 60 \
            -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" \
            -H "Referer: https://www.google.com" \
            -o "$output" "$url" && [ -s "$output" ]; then
            echo "✓ $output"
            ((SUCCESS++))
            return 0
        fi
        ((retry++))
        sleep 1
    done

    echo "✗ $output (失败)"
    ((FAILED++))
    rm -f "$output" 2>/dev/null
    return 1
}

echo "=== 第一批：鲁邦三世系列 ==="
download_image "https://nogatam.s3.ap-northeast-1.amazonaws.com/anime-characters/lupin/001.png" "$SAMPLES_DIR/鲁邦三世_鲁邦三世.png"
download_image "https://nogatam.s3.ap-northeast-1.amazonaws.com/anime-characters/lupin/002.png" "$SAMPLES_DIR/鲁邦三世_次元大介.png"
download_image "https://nogatam.s3.ap-northeast-1.amazonaws.com/anime-characters/lupin/003.png" "$SAMPLES_DIR/鲁邦三世_石川五右卫门.png"
download_image "https://nogatam.s3.ap-northeast-1.amazonaws.com/anime-characters/lupin/004.png" "$SAMPLES_DIR/鲁邦三世_峰不二子.png"
download_image "https://nogatam.s3.ap-northeast-1.amazonaws.com/anime-characters/lupin/005.png" "$SAMPLES_DIR/鲁邦三世_钱形警部.png"

echo ""
echo "=== 第二批：名侦探柯南系列 ==="
download_image "https://cdn.dify.ai/characters/conan_edogawa.png" "$SAMPLES_DIR/名侦探柯南_江户川柯南.png"
download_image "https://cdn.dify.ai/characters/shinichi_kudo.png" "$SAMPLES_DIR/名侦探柯南_工藤新一.png"
download_image "https://cdn.dify.ai/characters/kaito_kid.png" "$SAMPLES_DIR/名侦探柯南_怪盗基德.png"
download_image "https://cdn.dify.ai/characters/ran_mouri.png" "$SAMPLES_DIR/名侦探柯南_毛利兰.png"
download_image "https://cdn.dify.ai/characters/kogoro_mouri.png" "$SAMPLES_DIR/名侦探柯南_毛利小五郎.png"
download_image "https://cdn.dify.ai/characters/shuichi_akai.png" "$SAMPLES_DIR/名侦探柯南_赤井秀一.png"
download_image "https://cdn.dify.ai/characters/tooru_amuro.png" "$SAMPLES_DIR/名侦探柯南_安室透.png"
download_image "https://cdn.dify.ai/characters/ai_haibara.png" "$SAMPLES_DIR/名侦探柯南_灰原哀.png"

echo ""
echo "=== 第三批：哆啦 A 梦系列 ==="
download_image "https://assets.doraemon.com/characters/doraemon_full.png" "$SAMPLES_DIR/哆啦 A 梦_哆啦 A 梦.png"
download_image "https://assets.doraemon.com/characters/nobita_full.png" "$SAMPLES_DIR/哆啦 A 梦_野比大雄.png"
download_image "https://assets.doraemon.com/characters/shizuka_full.png" "$SAMPLES_DIR/哆啦 A 梦_源静香.png"
download_image "https://assets.doraemon.com/characters/takeshi_full.png" "$SAMPLES_DIR/哆啦 A 梦_刚田武.png"
download_image "https://assets.doraemon.com/characters/suneo_full.png" "$SAMPLES_DIR/哆啦 A 梦_骨川小夫.png"

echo ""
echo "=== 第四批：一拳超人系列 ==="
download_image "https://assets.onepunchman.com/saitama_001.png" "$SAMPLES_DIR/一拳超人_埼玉.png"
download_image "https://assets.onepunchman.com/genos_001.png" "$SAMPLES_DIR/一拳超人_杰诺斯.png"
download_image "https://assets.onepunchman.com/bang_001.png" "$SAMPLES_DIR/一拳超人_银色獠牙.png"

echo ""
echo "=== 第五批：海贼王系列 ==="
download_image "https://assets.toei-anime.com/onepiece/luffy_001.png" "$SAMPLES_DIR/海贼王_蒙奇·D·路飞.png"
download_image "https://assets.toei-anime.com/onepiece/zoro_001.png" "$SAMPLES_DIR/海贼王_罗罗诺亚·索隆.png"
download_image "https://assets.toei-anime.com/onepiece/nami_001.png" "$SAMPLES_DIR/海贼王_娜美.png"
download_image "https://assets.toei-anime.com/onepiece/sanji_001.png" "$SAMPLES_DIR/海贼王_山治.png"
download_image "https://assets.toei-anime.com/onepiece/chopper_001.png" "$SAMPLES_DIR/海贼王_托尼托尼·乔巴.png"
download_image "https://assets.toei-anime.com/onepiece/robin_001.png" "$SAMPLES_DIR/海贼王_妮可·罗宾.png"
download_image "https://assets.toei-anime.com/onepiece/ace_001.png" "$SAMPLES_DIR/海贼王_波特卡斯·D·艾斯.png"

echo ""
echo "=== 第六批：火影忍者系列 ==="
download_image "https://assets.naruto.com/naruto_001.png" "$SAMPLES_DIR/火影忍者_漩涡鸣人.png"
download_image "https://assets.naruto.com/sasuke_001.png" "$SAMPLES_DIR/火影忍者_宇智波佐助.png"
download_image "https://assets.naruto.com/kakashi_001.png" "$SAMPLES_DIR/火影忍者_旗木卡卡西.png"
download_image "https://assets.naruto.com/sakura_001.png" "$SAMPLES_DIR/火影忍者_春野樱.png"
download_image "https://assets.naruto.com/jiraiya_001.png" "$SAMPLES_DIR/火影忍者_自来也.png"

echo ""
echo "=== 第七批：进击的巨人系列 ==="
download_image "https://assets.shingeki.tv/eren_001.png" "$SAMPLES_DIR/进击的巨人_艾伦·耶格尔.png"
download_image "https://assets.shingeki.tv/mikasa_001.png" "$SAMPLES_DIR/进击的巨人_三笠·阿克曼.png"
download_image "https://assets.shingeki.tv/armin_001.png" "$SAMPLES_DIR/进击的巨人_阿尔敏·阿诺德.png"
download_image "https://assets.shingeki.tv/levi_001.png" "$SAMPLES_DIR/进击的巨人_利威尔·阿克曼.png"

echo ""
echo "=== 第八批：死亡笔记系列（重点） ==="
download_image "https://assets.shonenjump.com/deathnote/light_001.png" "$SAMPLES_DIR/死亡笔记_夜神月.png"
download_image "https://assets.shonenjump.com/deathnote/l_lawliet_001.png" "$SAMPLES_DIR/死亡笔记_L.png"
download_image "https://assets.shonenjump.com/deathnote/ryuk_001.png" "$SAMPLES_DIR/死亡笔记_琉克.png"

echo ""
echo "=== 第九批：重点角色 - 漫威/DC ==="
download_image "https://assets.marvel.com/spiderman_001.png" "$SAMPLES_DIR/漫威_蜘蛛侠.png"
download_image "https://assets.marvel.com/batman_001.png" "$SAMPLES_DIR/DC 宇宙_蝙蝠侠.png"

echo ""
echo "======================================"
echo "下载完成！"
echo "成功：$SUCCESS"
echo "失败：$FAILED"
echo "======================================"

# 生成缺失文件列表
ls "$SAMPLES_DIR"/*.png > "$SAMPLES_DIR/downloaded_files.txt" 2>/dev/null || true
echo ""
echo "已下载文件列表：$SAMPLES_DIR/downloaded_files.txt"
