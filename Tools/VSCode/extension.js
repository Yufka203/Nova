const vscode = require('vscode');
const { execFile } = require('node:child_process');
const path = require('node:path');

exports.activate = context => {
    const output = vscode.window.createOutputChannel('Nova');
    const runner = context.asAbsolutePath('bin/nova.exe');
    require('./intellisense').register(context, runner);
    let running;
    context.subscriptions.push(output, { dispose: () => running?.kill() });
    context.subscriptions.push(vscode.commands.registerCommand('nova.run', async uri => {
        const doc = uri instanceof vscode.Uri
            ? await vscode.workspace.openTextDocument(uri)
            : vscode.window.activeTextEditor?.document;
        if (!doc || doc.languageId !== 'nova') return;
        running?.kill();
        output.clear();
        output.show(true);
        const child = execFile(runner, ['-'], {
            windowsHide: true, timeout: 10000, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8'
        }, (error, stdout, stderr) => {
            if (running !== child) return;
            running = undefined;
            output.append(stdout);
            if (stderr) output.append(path.basename(doc.fileName) + stderr);
            if (error && !stderr) output.appendLine('Nova çalıştırılamadı. ' + error.message);
            if (!error && !stdout) output.appendLine('Program çıktı üretmeden tamamlandı.');
        });
        running = child;
        child.stdin.on('error', err => {
            if (running === child && err.code !== 'EPIPE') output.appendLine(err.message);
        });
        child.stdin.end(doc.getText(), 'utf8');
    }));
};
