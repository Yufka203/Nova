const vscode = require('vscode');
const { execFile } = require('node:child_process');

function readFields(runner, text) {
    return new Promise((resolve, reject) => {
        const child = execFile(runner, ['--fields', '-'], {
            windowsHide: true, encoding: 'utf8', timeout: 5000
        }, (error, stdout, stderr) => {
            if (error) return reject(new Error(stderr || error.message));
            const fields = stdout.trim().split(/\r?\n/).filter(Boolean).map(line => {
                const [name, low, high, initial] = line.split('\t');
                return { name, min: Number(low), max: Number(high), initial: Number(initial) };
            });
            resolve(fields);
        });
        child.stdin.on('error', reject);
        child.stdin.end(text, 'utf8');
    });
}

const storageKey = doc => 'nova.values:' + doc.uri.toString();

function valid(field, value) {
    const rounded = Math.fround(value);
    return typeof value === 'number' && Number.isFinite(rounded) &&
        rounded >= Math.fround(field.min) && rounded <= Math.fround(field.max);
}

async function inspect(context, runner, uri) {
    const doc = uri instanceof vscode.Uri ? await vscode.workspace.openTextDocument(uri)
        : vscode.window.activeTextEditor?.document;
    if (doc?.languageId !== 'nova') return;
    const key = storageKey(doc);
    const values = new Map(context.workspaceState.get(key, []));
    const fields = await readFields(runner, doc.getText());
    const options = fields.map(f => ({
        label: f.name, field: f,
        description: String(values.get(f.name) ?? f.initial) + '  [' + f.min + ', ' + f.max + ']'
    }));
    if (values.size) options.push({ label: '$(discard) Tüm alanları sıfırla' });
    if (!options.length) {
        return vscode.window.showInformationMessage('Alan tanımlamak için expose(0, 12) float speed = 3; kullan.');
    }
    const item = await vscode.window.showQuickPick(options, { title: 'Nova · Oyun alanları' });
    if (!item) return;
    if (!item.field) return context.workspaceState.update(key, undefined);
    const field = item.field;
    const input = await vscode.window.showInputBox({
        title: field.name + ' · ' + field.min + ' … ' + field.max,
        prompt: 'Bu dosyayı çalıştırırken kullanılacak değer. Kaynak dosyası değişmez.',
        value: String(values.get(field.name) ?? field.initial),
        validateInput: s => s.trim() && valid(field, Number(s.replace(',', '.')))
            ? null : 'Aralık içinde bir sayı yaz.'
    });
    if (input === undefined) return;
    values.set(field.name, Number(input.replace(',', '.')));
    await context.workspaceState.update(key, [...values]);
}

async function overrides(context, runner, doc, text) {
    const values = new Map(context.workspaceState.get(storageKey(doc), []));
    if (!values.size) return [];
    const result = [];
    for (const f of await readFields(runner, text)) {
        const value = values.get(f.name);
        if (valid(f, value)) result.push('--set', f.name + '=' + value);
    }
    return result;
}

module.exports = { inspect, overrides };
