import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('postbuild - itchio-iframe page generation', () => {
    it('vygenerovaný dist/itchio-iframe/index.html existuje a má správnou konfiguraci', () => {
        const filePath = path.resolve(__dirname, '../../dist/itchio-iframe/index.html');
        expect(fs.existsSync(filePath)).toBe(true);

        const content = fs.readFileSync(filePath, 'utf8');
        expect(content).toContain('lang="en"');
        expect(content).toContain('window.__APP_CONFIG__ = { isIframe: true, isItchio: true, showCookies: false, enableChat: false, showFullscreenButton: true, lang: "en" };');
        expect(content).toContain('<div id="root"></div>');
    });
});
