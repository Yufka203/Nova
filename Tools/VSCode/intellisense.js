const vscode = require('vscode');
const { execFile } = require('node:child_process');

const types = ['int', 'float', 'string', 'bool'];

function complete(doc, position) {
    const prefix = doc.getText(new vscode.Range(0, 0, position.line, position.character));
    // Replace comments and strings before looking for statement boundaries.
    let inside = false;
    const code = prefix.replace(/\/\/[^\r\n]*|"(?:\\[^\r\n]|[^\\"\r\n])*("|\\?(?=\r?\n|$))/g,
        (match, closing, index) => {
            if (index + match.length === prefix.length && closing !== '"') inside = true;
            return ' ';
        });
    if (inside) return [];
    const statements = code.split(';');
    const current = statements.pop().replace(/[a-zA-Z_]\w*$/, '').trim();
    const vars = new Map();
    for (const statement of statements) {
        const declaration = /^\s*(int|float|string|bool)\s+([A-Za-z_]\w*)\s*=/.exec(statement);
        if (declaration) vars.set(declaration[2], declaration[1]);
    }
    const kinds = vscode.CompletionItemKind;
    const result = [];
    function suggest(label, kind, detail) {
        const item = new vscode.CompletionItem(label, kind);
        item.detail = detail;
        result.push(item);
        return item;
    }
    if (!current) {
        for (const type of types) suggest(type, kinds.Keyword, type + ' değişkeni');
        const print = suggest('print', kinds.Function, 'print(ifade) — Ekrana yaz');
        print.insertText = new vscode.SnippetString('print($1);$0');
    } else if (types.includes(current)) {
        return [];
    } else {
        for (const word of ['true', 'false']) suggest(word, kinds.Constant, 'bool');
    }
    for (const [name, type] of vars) {
        suggest(name, kinds.Variable, type + ' ' + name).sortText = '0' + name;
    }
    return result;
}

function diagnostic(doc, message) {
    const match = /^:(\d+):(\d+) \[(N\d+)\] (.+)/.exec(message);
    if (!match) return;
    let line = Math.min(doc.lineCount - 1, Number(match[1]) - 1);
    let text = doc.lineAt(line).text;
    // Nova counts Unicode code points, VS Code counts UTF-16 units.
    let start = Array.from(text).slice(0, Number(match[2]) - 1).join('').length;
    if (start === text.length) {
        while (line > 0 && !text.trim()) text = doc.lineAt(--line).text;
        start = Math.max(0, text.trimEnd().length - 1);
    }
    const token = /^(?:[A-Za-z_]\w*|\d+(?:\.\d+)?|"(?:\\.|[^"\\])*"?|.)/u.exec(text.slice(start));
    const range = new vscode.Range(line, start, line, start + (token?.[0].length || 0));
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
        vscode.languages.registerCompletionItemProvider('nova', { provideCompletionItems: complete }),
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
