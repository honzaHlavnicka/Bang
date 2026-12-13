import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, '../..');
const DIST_APIDOCS = path.join(__dirname, 'dist', 'apidocs');
const MVN_CMD = process.platform === 'win32' ? 'mvn.cmd' : 'mvn';

console.log('----');
console.log('| Generování Javadoc dokumentace SDK...');

try {
    execFileSync(MVN_CMD, ['-pl', 'plugin-sdk', 'compile', 'javadoc:javadoc', '-q'], {
        cwd: REPO_ROOT,
        stdio: 'inherit',
        shell: process.platform === 'win32'
    });
} catch (err) {
    console.error('| Chyba při generování Javadocu (Maven selhal).');
    console.log('----');
    process.exit(err.status || 1);
}

const mozneCesty = [
    path.join(REPO_ROOT, 'plugin-sdk', 'target', 'reports', 'apidocs'),
    path.join(REPO_ROOT, 'plugin-sdk', 'target', 'site', 'apidocs')
];
const zdroj = mozneCesty.find((cesta) => fs.existsSync(path.join(cesta, 'index.html')));

if (!zdroj) {
    console.error('| Chyba: Vygenerovaný Javadoc (index.html) nebyl nalezen v plugin-sdk/target/.');
    console.log('----');
    process.exit(1);
}

fs.rmSync(DIST_APIDOCS, { recursive: true, force: true });
fs.mkdirSync(DIST_APIDOCS, { recursive: true });
fs.cpSync(zdroj, DIST_APIDOCS, { recursive: true });

console.log(`| Javadoc zkopírován do: ${path.relative(__dirname, DIST_APIDOCS)}`);
console.log('----');
