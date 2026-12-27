const vscode = require('vscode');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { inspect, overrides } = require('./inspector');

exports.activate = context => {
    const output = vscode.window.createOutputChannel('Nova');
    const runner = context.asAbsolutePath('bin/nova.exe');
    require('./intellisense').register(context, runner);
    context.subscriptions.push(vscode.commands.registerCommand('nova.inspect', uri =>
        inspect(context, runner, uri).catch(err => vscode.window.showErrorMessage(err.message))));
    let running;
    let generation = 0;
    context.subscriptions.push(output, { dispose: () => running?.kill() });
    context.subscriptions.push(vscode.commands.registerCommand('nova.run', async uri => {
        const doc = uri instanceof vscode.Uri
            ? await vscode.workspace.openTextDocument(uri)
            : vscode.window.activeTextEditor?.document;
        if (!doc || doc.languageId !== 'nova') return;
        const id = ++generation;
        running?.kill();
        running = undefined;
        const text = doc.getText();
        output.clear();
        output.show(true);
        const config = vscode.workspace.getConfiguration('nova', doc.uri);
        const frames = config.get('frames', 1);
        const fps = config.get('fps', 60);
        const fixedFps = config.get('fixedFps', 60);
        const args = ['--frames', String(frames), '--dt', String(1 / fps),
            '--fixed-fps', String(fixedFps)];
        if (config.get('showEvents', false)) args.push('--events');
        for (const [name, value] of Object.entries(config.get('axes', {}))) {
            if (typeof value === 'number' && /^\w+$/.test(name)) args.push('--axis', name + '=' + value);
        }
        const buttons = config.get('buttons', []);
        if (Array.isArray(buttons)) for (const button of buttons) {
            if (typeof button === 'string' && /^\w+$/.test(button)) args.push('--button', button);
        }
        try {
            args.push(...await overrides(context, runner, doc, text), '-');
        } catch (error) {
            if (id === generation) output.appendLine(error.message);
            return;
        }
        if (id !== generation) return;
        const child = execFile(runner, args, {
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
        child.stdin.end(text, 'utf8');
    }));
};
