const vscode = require('vscode');
const assert = require('node:assert/strict');

exports.run = async () => {
    const doc = await vscode.workspace.openTextDocument({ language: 'nova', content: 'int health = 10;\nprint(hea);' });
    await vscode.extensions.getExtension('nova-engine.nova-language').activate();
    const items = async (line, col) => (await vscode.commands.executeCommand(
        'vscode.executeCompletionItemProvider', doc.uri, new vscode.Position(line, col)
    )).items;
    const novaIssues = () => vscode.languages.getDiagnostics(doc.uri).filter(d => d.source === 'Nova');
    async function expectIssue(code, text) {
        for (let i = 0; i < 60; i++) {
            const [d] = novaIssues();
            if (code ? d?.code === code : !d) {
                if (d) {
                    assert.equal(d.severity, vscode.DiagnosticSeverity.Error);
                    assert.equal(doc.getText(d.range), text);
                }
                return;
            }
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        assert.fail('Expected ' + code + ', got ' + JSON.stringify(novaIssues()));
    }
    async function replace(text) {
        const edit = new vscode.WorkspaceEdit();
        edit.replace(doc.uri, new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), text);
        assert(await vscode.workspace.applyEdit(edit));
    }
    assert((await items(1, 9)).some(i => i.label === 'health' && i.detail === 'int health'));
    assert((await items(1, 2)).some(i => i.label === 'print'));
    await expectIssue('N301', 'hea');
    await replace('print("🌟"); int x = "abc";');
    await expectIssue('N303', '"abc"');
    await replace('int x = 1\n');
    await expectIssue('N201', '1');
    await replace('int x = 7 // puan\nprint(x);');
    await new Promise(resolve => setTimeout(resolve, 400));
    await expectIssue('N201', '7');
    const actions = await vscode.commands.executeCommand('vscode.executeCodeActionProvider',
        doc.uri, novaIssues()[0].range, 'quickfix', 10);
    const fix = actions.find(a => a.title === 'Noktalı virgül ekle');
    assert(fix?.edit);
    await vscode.workspace.applyEdit(fix.edit);
    assert(doc.getText().startsWith('int x = 7; // puan'));
    await expectIssue(null);
    await replace('int x = @;');
    await expectIssue('N101', '@');
    await replace('int x = 1; print(x); // x');
    await expectIssue(null);
    assert(!(await items(0, doc.lineAt(0).text.length)).some(i => i.detail === 'int x'));
    const end = () => doc.positionAt(doc.getText().length);
    const list = () => items(end().line, end().character);
    const labels = async () => (await list()).map(i => i.label);
    await replace('Vector3 pos = Vector3.');
    assert((await labels()).includes('Forward'));
    await replace('Vector3 pos = Vector3.Zero; print(pos.');
    for (const component of 'xyz') assert((await labels()).includes(component));
    await replace('expose(0, 12) float speed = 2;\non frame(float dt) {\nprint(');
    assert((await list()).some(i => i.detail === 'float speed'));
    assert((await list()).some(i => i.detail === 'float dt'));
    assert((await labels()).includes('moveTowards'));
    await replace('while(true){ if(true) { ');
    assert((await labels()).includes('break'));
    await replace('if(true) { int hidden = 1; } print(');
    assert(!(await labels()).includes('hidden'));
    await replace('/* int fake = 1; */ print(');
    assert(!(await labels()).includes('fake'));
    await replace('print(clamp(max(1, 2), 0, ');
    const help = await vscode.commands.executeCommand('vscode.executeSignatureHelpProvider', doc.uri, end());
    assert.equal(help.activeParameter, 2);
    assert(help.signatures[0].label.startsWith('clamp('));
    await replace('Vector3 pos = Vector3.Zero;\nprint(pos);');
    const defs = await vscode.commands.executeCommand('vscode.executeDefinitionProvider', doc.uri, new vscode.Position(1, 7));
    assert.equal(defs[0].range.start.character, 8);
    const hover = await vscode.commands.executeCommand('vscode.executeHoverProvider', doc.uri, new vscode.Position(1, 7));
    assert(hover.some(h => h.contents.some(c => c.value?.includes('Vector3 pos'))));
    await replace('const int lives = 3; lives -= 1;');
    await expectIssue('N306', 'lives');
    await replace('print(normalize(1));');
    await expectIssue('N307', 'normalize');
    await replace('on frame(float dt) { print(Vector3.Forward * dt); }');
    await expectIssue(null);
    await replace('on ');
    for (const name of ['start', 'fixed', 'frame']) assert((await labels()).includes(name));
    await replace('on fixed(float step) { print(');
    assert((await list()).some(i => i.detail === 'float step'));
    await replace('int damage(int base, int armor) { return ');
    assert((await list()).some(i => i.detail === 'int armor'));
    await replace('int damage(int base, int armor) { return max(0, base-armor); }\nprint(dam');
    assert((await labels()).includes('damage'));
    await replace('int damage(int base, int armor) { return max(0, base-armor); }\nprint(damage(3, ');
    const custom = await vscode.commands.executeCommand('vscode.executeSignatureHelpProvider', doc.uri, end());
    assert.equal(custom.activeParameter, 1);
    assert.equal(custom.signatures[0].label, 'damage(int base, int armor) → int');
    await replace('void reset() { return; }\nreset();');
    await expectIssue(null);
    assert((await vscode.commands.getCommands()).includes('nova.inspect'));
    await replace('on fixed(float dt) { if (');
    const builtins = await labels();
    for (const name of ['pressed','button','released','axis','rotateY','smoothstep','randomInt','random','reflect','bodyVelocity','isGrounded','collisionEnter','triggerExit'])
        assert(builtins.includes(name), name);
    await replace('on start() { ');
    assert((await labels()).includes('emit'));
    for (const name of ['seed','addForce','addImpulse','setVelocity']) assert((await labels()).includes(name),name);
    const extension = vscode.extensions.getExtension('nova-engine.nova-language');
    const { overrides } = require(extension.extensionPath + '/inspector.js');
    const saved = { workspaceState: { get: () => [['speed', 6], ['removed', 1]] } };
    const exe = extension.extensionPath + '/bin/nova.exe';
    assert.deepEqual(await overrides(saved, exe, doc, 'expose(0,12) float speed=3; while(true){}'), ['--set', 'speed=6']);
    assert.deepEqual(await overrides(saved, exe, doc, 'expose(0,4) float speed=3;'), []);
    await replace('for(int i = 0; i < 4; i++) { print(');
    assert((await list()).some(i => i.detail === 'int i'));
    await replace('for(int i = 0; i < 4; i++) {} print(');
    assert(!(await list()).some(i => i.detail === 'int i'));
    await replace('on start() { print(late); }\nint late = 4;');
    assert((await items(0, 20)).some(i => i.detail === 'int late'));
    console.log('NOVA_INTELLISENSE_OK');
};
