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
    await replace('int x = @;');
    await expectIssue('N101', '@');
    await replace('int x = 1; print(x); // x');
    await expectIssue(null);
    assert(!(await items(0, doc.lineAt(0).text.length)).some(i => i.detail === 'int x'));
    console.log('NOVA_INTELLISENSE_OK');
};
