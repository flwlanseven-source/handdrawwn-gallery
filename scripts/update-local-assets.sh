#!/usr/bin/env bash
# 更新本地前端资源 (Tailwind CSS + Lucide Icons)
# 用法: ./scripts/update-local-assets.sh

set -e

PUBLIC_DIR="$(dirname "$0")/../public"

echo "Downloading Tailwind CSS Play CDN..."
curl -sL "https://cdn.tailwindcss.com" -o "$PUBLIC_DIR/tailwind.min.js"
SIZE=$(wc -c < "$PUBLIC_DIR/tailwind.min.js")
echo "✓ tailwind.min.js ($SIZE bytes)"

echo "Downloading Lucide Icons..."
curl -sL "https://unpkg.com/lucide@latest" -o "$PUBLIC_DIR/lucide.min.js"
SIZE=$(wc -c < "$PUBLIC_DIR/lucide.min.js")
echo "✓ lucide.min.js ($SIZE bytes)"

echo ""
echo "Done. All assets updated locally."
