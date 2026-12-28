const vscode = require('vscode');
const { execFile } = require('node:child_process');
const { types, directions, functions, contextAt, activeCall } = require('./language');

function context(doc, position) {
    const ctx = contextAt(doc.getText(new vscode.Range(0, 0, position.line, position.character)));
    if (ctx.event && !ctx.inside) {
        // Event bodies are compiled after all top-level statements.
        const full = contextAt(doc.getText());
        for (const [name, info] of full.globals) if (!ctx.vars.has(name)) ctx.vars.set(name, info);
        ctx.userFunctions = full.userFunctions;
    }
    return ctx;
}

function complete(doc, position) {
    const { vars, userFunctions, enclosing, inside, code, current, top, loop } = context(doc, position);
    if (inside) return [];
    const before = current.replace(/[a-zA-Z_]\w*$/, '').trim();
    const kinds = vscode.CompletionItemKind;
    const result = [];
    function suggest(label, kind, detail, snippet) {
        const item = new vscode.CompletionItem(label, kind);
        item.detail = detail;
        if (snippet) item.insertText = new vscode.SnippetString(snippet);
        result.push(item);
        return item;
    }
    function suggestFunction(fn, statement) {
        const args = (fn.names || fn.params).map((p, i) => '$' + '{' + (i + 1) + ':' + p + '}');
        const snippet = fn.name + '(' + args.join(', ') + ')' + (statement ? ';' : '') + '$0';
        const item = suggest(fn.name, kinds.Function, fn.label, snippet);
        item.documentation = fn.description;
    }
    const member = /(\w+|\))\s*\.$/.exec(before);
    if (member) {
        if (member[1] === 'Vector3') {
            for (const [name, hint] of Object.entries(directions))
                suggest(name, kinds.Constant, hint);
        } else if (vars.get(member[1])?.type === 'Vector3' || member[1] === ')' ||
                   Object.hasOwn(directions, member[1])) {
            for (const axis of 'xyz') suggest(axis, kinds.Field, 'float ' + axis);
        }
        return result;
    }
    if (!before || before === 'const') {
        for (const type of types) suggest(type, kinds.Keyword, type + ' değişkeni');
        if (before === 'const') return result;
        suggest('const', kinds.Keyword, 'Salt okunur değişken', 'const $1 $2 = $3;$0');
        suggestFunction(functions.get('emit'), true);
        for (const name of ['seed', 'addForce', 'addImpulse', 'setVelocity']) suggestFunction(functions.get(name), true);
        suggest('print', kinds.Function, functions.get('print').label, 'print($1);$0');
        suggest('if', kinds.Keyword, 'Koşul', 'if ($1) {\n\t$0\n}');
        suggest('for', kinds.Keyword, 'Sayaçlı döngü', 'for (int i = 0; i < $1; i++) {\n\t$0\n}');
        suggest('while', kinds.Keyword, 'Koşullu döngü', 'while ($1) {\n\t$0\n}');
        if (code.slice(0, code.length - current.length).trimEnd().endsWith('}'))
            suggest('else', kinds.Keyword, 'Alternatif blok', 'else {\n\t$0\n}');
        if (loop) {
            suggest('break', kinds.Keyword, 'Döngüden çık', 'break;');
            suggest('continue', kinds.Keyword, 'Sonraki tekrara geç', 'continue;');
        }
        if (enclosing)
            suggest('return', kinds.Keyword, 'Fonksiyondan dön', enclosing.type === 'void' ? 'return;' : 'return $1;$0');
        for (const fn of userFunctions.values()) suggestFunction(fn, true);
        if (top) {
            suggest('void', kinds.Keyword, 'Sonuç döndürmeyen fonksiyon', 'void $1($2) {\n\t$0\n}');
            suggest('on start', kinds.Event, 'Alan ayarlarından sonra bir kez çağrılır', 'on start() {\n\t$0\n}');
            suggest('on fixed', kinds.Event, 'Sabit süreli fizik adımı', 'on fixed(float dt) {\n\t$0\n}');
            suggest('on frame', kinds.Event, 'Her karede çağrılır', 'on frame(float dt) {\n\t$0\n}');
            suggest('expose', kinds.Keyword, 'Ayarlanabilir alan', 'expose(0, 12) float $1 = $2;$0');
        }
    } else if (before === 'on' && top) {
        suggest('start', kinds.Event, 'Başlangıç olayı', 'start() {\n\t$0\n}');
        suggest('fixed', kinds.Event, 'Sabit süreli fizik adımı', 'fixed(float dt) {\n\t$0\n}');
        suggest('frame', kinds.Event, 'Kare olayı', 'frame(float dt) {\n\t$0\n}');
        return result;
    } else if (types.includes(before) || /^const\s+\w+$/.test(before)) return [];
    else {
        for (const word of ['true', 'false']) suggest(word, kinds.Constant, 'bool');
        for (const fn of functions.values()) {
            if (fn.type === 'void' || fn.name === 'expose' || userFunctions.has(fn.name)) continue;
            suggestFunction(fn, false);
        }
        for (const fn of userFunctions.values()) if (fn.type !== 'void') suggestFunction(fn, false);
    }
    for (const [name, info] of vars) {
        if (!before && info.readOnly) continue;
        const kind = info.readOnly ? kinds.Constant : kinds.Variable;
        suggest(name, kind, info.type + ' ' + name).sortText = '0' + name;
    }
    return result;
}

function signature(doc, position) {
    const { current, inside, userFunctions } = context(doc, position);
    if (inside) return;
    const call = activeCall(current);
    const fn = userFunctions.get(call?.name) || functions.get(call?.name);
    if (!fn) return;
    const info = new vscode.SignatureInformation(fn.label, fn.description);
    info.parameters = fn.params.map(name => new vscode.ParameterInformation(name));
    const help = new vscode.SignatureHelp();
    help.signatures = [info];
    help.activeSignature = 0;
    help.activeParameter = Math.max(0, Math.min(call.index, fn.params.length - 1));
    return help;
}

function symbol(doc, position) {
    const range = doc.getWordRangeAtPosition(position, /[A-Za-z_]\w*/);
    if (!range) return;
    const { vars, userFunctions, inside } = context(doc, range.start);
    if (inside) return;
    const word = doc.getText(range);
    const entry = vars.get(word);
    if (entry) return {
        description: (entry.readOnly ? 'const ' : '') + entry.type + ' ' + word,
        location: new vscode.Location(doc.uri, doc.positionAt(entry.at)), range
    };
    const declared = userFunctions.get(word);
    if (declared) return {
        description: declared.label, range, location: new vscode.Location(doc.uri, doc.positionAt(declared.at))
    };
    const fn = functions.get(word);
    if (fn) return { description: fn.label + '\n\n' + fn.description, range };
}

function missingSemicolon(message) {
    return message.startsWith("';' bekleniyordu.");
}

function semicolonRange(doc, line, column) {
    const prefix = doc.getText(new vscode.Range(0, 0, line, column));
    // Keep the insertion before trailing whitespace and comments, even on the next line.
    let end = 0;
    for (const token of prefix.matchAll(/\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\r\n])*"|\S/gu)) {
        if (!token[0].startsWith('//') && !token[0].startsWith('/*')) end = token.index + token[0].length;
    }
    return new vscode.Range(doc.positionAt(Math.max(0, end - 1)), doc.positionAt(end));
}

function quickFixes(doc, range, context) {
    const actions = [];
    for (const issue of context.diagnostics) {
        if (issue.source !== 'Nova' || issue.code !== 'N201' || !missingSemicolon(issue.message)) continue;
        const fix = new vscode.CodeAction('Noktalı virgül ekle', vscode.CodeActionKind.QuickFix);
        fix.edit = new vscode.WorkspaceEdit();
        fix.edit.insert(doc.uri, issue.range.end, ';');
        fix.diagnostics = [issue];
        fix.isPreferred = true;
        actions.push(fix);
    }
    return actions;
}

function diagnostic(doc, message) {
    const match = /^:(\d+):(\d+) \[(N\d+)\] (.+)/.exec(message);
    if (!match) return;
    let line = Math.min(doc.lineCount - 1, Number(match[1]) - 1);
    let text = doc.lineAt(line).text;
    // Nova counts Unicode code points, VS Code counts UTF-16 units.
    let start = Array.from(text).slice(0, Number(match[2]) - 1).join('').length;
    const missing = missingSemicolon(match[4]) && semicolonRange(doc, line, start);
    if (start === text.length) {
        while (line > 0 && !text.trim()) text = doc.lineAt(--line).text;
        start = Math.max(0, text.trimEnd().length - 1);
    }
    const token = /^(?:[A-Za-z_]\w*|\d+(?:\.\d+)?|"(?:\\.|[^"\\])*"?|.)/u.exec(text.slice(start));
    const range = missing || new vscode.Range(line, start, line, start + (token?.[0].length || 0));
    const issue = new vscode.Diagnostic(range, match[4], vscode.DiagnosticSeverity.Error);
    issue.source = 'Nova';
    issue.code = match[3];
    return issue;
}

exports.register = (context, runner) => {
    const issues = vscode.languages.createDiagnosticCollection('nova');
    const jobs = new Map();
    function cancel(doc) {
        const job = jobs.get(doc);
        if (!job) return;
        jobs.delete(doc);
        clearTimeout(job.timer);
        job.child?.kill();
    }
    function check(doc) {
        if (doc.languageId !== 'nova') return;
        cancel(doc);
        const job = { version: doc.version };
        jobs.set(doc, job);
        job.timer = setTimeout(() => {
            job.child = execFile(runner, ['--check', '-'], {
                windowsHide: true, timeout: 5000, encoding: 'utf8'
            }, (error, _, stderr) => {
                if (jobs.get(doc) !== job) return;
                jobs.delete(doc);
                if (doc.isClosed || doc.version !== job.version) return;
                const issue = diagnostic(doc, stderr);
                if (error && !issue) console.error('Nova denetimi başarısız', error.message);
                issues.set(doc.uri, issue ? [issue] : []);
            });
            job.child.stdin.on('error', err => {
                if (err.code !== 'EPIPE') console.error(err.message);
            });
            job.child.stdin.end(doc.getText(), 'utf8');
        }, 220);
    }
    context.subscriptions.push(
        issues,
        vscode.languages.registerCodeActionsProvider('nova', { provideCodeActions: quickFixes },
            { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }),
        vscode.languages.registerCompletionItemProvider('nova', { provideCompletionItems: complete }, '.'),
        vscode.languages.registerSignatureHelpProvider('nova', { provideSignatureHelp: signature }, '(', ','),
        vscode.languages.registerDefinitionProvider('nova', {
            provideDefinition(doc, pos) { return symbol(doc, pos)?.location; }
        }),
        vscode.languages.registerHoverProvider('nova', {
            provideHover(doc, pos) {
                const entry = symbol(doc, pos);
                if (entry) return new vscode.Hover(entry.description, entry.range);
            }
        }),
        vscode.workspace.onDidOpenTextDocument(check),
        vscode.workspace.onDidChangeTextDocument(e => check(e.document)),
        vscode.workspace.onDidCloseTextDocument(doc => {
            cancel(doc);
            if (doc.languageId === 'nova') issues.delete(doc.uri);
        }),
        { dispose() { for (const doc of jobs.keys()) cancel(doc); } }
    );
    vscode.workspace.textDocuments.forEach(check);
};
