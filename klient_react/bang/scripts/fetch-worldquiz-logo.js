import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const targetPath = path.resolve(__dirname, '..', 'public', 'img', 'world-quiz-logo.webp');
const sourceUrl = 'https://world-quiz.com/newlogo.webp';

async function main() {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });

    const res = await fetch(sourceUrl);
    if (!res.ok) {
        throw new Error(`Failed to download ${sourceUrl}: HTTP ${res.status}`);
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(targetPath, buffer);
    console.log(`Saved ${targetPath} (${buffer.length} bytes)`);
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
