// Nova v0.2 editor metadata. Keep signatures in sync with Runtime/Math.cpp.
const types = ['int', 'float', 'string', 'bool', 'Vector3'];
const directions = {
    Forward: '+Z yönü', Up: '+Y yönü', Right: '+X yönü',
    Zero: 'Tüm bileşenler sıfır', One: 'Tüm bileşenler bir'
};
const functions = new Map();
function fn(name, args, type, description) {
    const params = args ? args.split(', ') : [];
    functions.set(name, { name, params, type, description, label: name + '(' + args + ') → ' + type });
}
fn('Vector3', 'x, y, z', 'Vector3', 'Üç sayıdan bir vektör oluşturur.');
fn('abs', 'x', 'int | float', 'Mutlak değer.');
fn('min', 'a, b', 'int | float', 'Küçük değeri döndürür.');
fn('max', 'a, b', 'int | float', 'Büyük değeri döndürür.');
fn('clamp', 'value, min, max', 'int | float', 'Değeri belirtilen sınırlar içinde tutar.');
fn('lerp', 'a, b, t', 'float | Vector3', 'Doğrusal geçiş. t = 0 başlangıç, t = 1 hedef. t kırpılmaz.');
fn('moveTowards', 'current, target, step', 'float | Vector3', 'Hedefi geçmeden en fazla step kadar ilerler.');
fn('sin', 'radians', 'float', 'Radyan cinsinden açının sinüsü.');
fn('cos', 'radians', 'float', 'Radyan cinsinden açının kosinüsü.');
fn('sqrt', 'x', 'float', 'Negatif olmayan sayının karekökü.');
fn('floor', 'x', 'float', 'Aşağı yuvarlar.');
fn('ceil', 'x', 'float', 'Yukarı yuvarlar.');
fn('round', 'x', 'float', 'En yakın tam değere yuvarlar. Yarım değerler sıfırdan uzağa yuvarlanır.');
fn('length', 'v', 'float', 'Vektörün uzunluğu.');
fn('distance', 'a, b', 'float', 'İki nokta arasındaki uzaklık.');
fn('normalize', 'v', 'Vector3', 'Birim vektör üretir. Sıfır vektörü sıfır kalır.');
fn('dot', 'a, b', 'float', 'İki vektörün skaler çarpımı.');
fn('cross', 'a, b', 'Vector3', 'İki vektörün vektörel çarpımı.');
fn('button', 'name', 'bool', 'Düğme basılı olduğu sürece true döndürür.');
fn('pressed', 'name', 'bool', 'Yeni basışta bir kare ve bir fizik adımı boyunca true döndürür.');
fn('released', 'name', 'bool', 'Düğme bırakıldığında bir kez true döndürür.');
fn('emit', 'name, value', 'void', 'Motora adlandırılmış olay ve değer gönderir.');
fn('radians', 'degrees', 'float', 'Dereceyi radyana çevirir.');
fn('degrees', 'radians', 'float', 'Radyanı dereceye çevirir.');
fn('atan2', 'y, x', 'float', 'Yön açısını radyan olarak döndürür.');
fn('rotateY', 'v, angle', 'Vector3', 'Vektörü Y çevresinde radyan cinsinden döndürür.');
fn('smoothstep', 'low, high, x', 'float', 'İki eşik arasında yumuşak 0–1 geçişi.');
fn('reflect', 'v, normal', 'Vector3', 'Vektörü yüzey normaline göre yansıtır.');
fn('randomInt', 'min, max', 'int', 'Her iki uç dahil rastgele tam sayı.');
fn('random', '', 'float', '0 dahil, 1 hariç rastgele sayı.');
fn('addForce', 'vector', 'void', 'Bir fizik adımı boyunca kuvvet uygular (N).');
fn('addImpulse', 'vector', 'void', 'Anlık itki uygular (N·s).');
fn('setVelocity', 'vector', 'void', 'Dünya uzayındaki hızı ayarlar (m/s).');
fn('bodyVelocity', '', 'Vector3', 'Rigidbody hızını döndürür.');
fn('isGrounded', '', 'bool', 'Alttan katı bir yüzey destekliyorsa doğru.');
fn('collisionEnter', '', 'bool', 'Yeni bir katı temas başladı.');
fn('collisionStay', '', 'bool', 'Katı bir yüzeye temas ediyor.');
fn('collisionExit', '', 'bool', 'Bir katı temas bitti.');
fn('triggerEnter', '', 'bool', 'Bir tetikleyiciye giriş oldu.');
fn('triggerStay', '', 'bool', 'Tetikleyici örtüşmesi var.');
fn('triggerExit', '', 'bool', 'Bir tetikleyiciden çıkış oldu.');
fn('seed', 'value', 'void', 'Bu nesnenin rastgele sayı dizisini yeniden başlatır.');
fn('axis', 'name', 'float', 'Motorun verdiği -1 ile 1 arası girdi. Tanımsız eksen sıfır döndürür.');
fn('toString', 'value', 'string', 'Değeri print biçiminde metne dönüştürür.');
fn('print', 'value', 'void', 'Çıktı paneline bir satır yazar.');
fn('expose', 'min, max', 'float alan', 'Editörden ayarlanabilecek bir alan tanımlar.');

// Retain original UTF-16 offsets so definitions and editor ranges agree.
function mask(text) {
    let inside = false;
    const code = text.replace(/\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[^\r\n]|[^\\"\r\n])*("|\\?(?=\r?\n|$))/g,
        (part, quote, start) => {
            if (start + part.length === text.length) {
                inside = part.startsWith('//') ||
                    (part.startsWith('/*') && !part.slice(2).endsWith('*/')) ||
                    (part.startsWith('"') && quote !== '"');
            }
            return part.replace(/[^\r\n]/g, ' ');
        });
    return { code, inside };
}

function contextAt(text) {
    const { code, inside } = mask(text);
    const frames = [new Map()];
    const loops = [];
    const userFunctions = new Map();
    let enclosing, forHeader, event;
    let offset = 0;
    for (const match of code.matchAll(/[{};]/g)) {
        const chunk = code.slice(offset, match.index);
        if (match[0] === '{') {
            const header = /^\s*(void|int|float|string|bool|Vector3)\s+([a-zA-Z_]\w*)\s*\(([^()]*)\)\s*$/.exec(chunk);
            if (frames.length === 1) event = /^\s*on\s+(frame|fixed|start)\b/.test(chunk);
            frames.push(new Map());
            if (header) {
                const [, type, name, list] = header;
                const params = [], names = [];
                const start = offset + chunk.indexOf('(') + 1;
                for (const pair of list.matchAll(/\b(int|float|string|bool|Vector3)\s+(\w+)/g)) {
                    params.push(pair[0]);
                    names.push(pair[2]);
                    frames.at(-1).set(pair[2], {
                        type: pair[1], at: start + pair.index + pair[0].lastIndexOf(pair[2])
                    });
                }
                enclosing = { type, name, names, params, description: 'Nova fonksiyonu',
                    label: name + '(' + params.join(', ') + ') → ' + type,
                    at: offset + chunk.indexOf(name, chunk.indexOf(type) + type.length) };
                userFunctions.set(name, enclosing);
            }
            loops.push(!!forHeader || /^\s*while\b/.test(chunk));
            if (forHeader?.name) frames.at(-1).set(forHeader.name, forHeader);
            forHeader = undefined;
            const param = /\bon\s+(?:frame|fixed)\s*\(\s*float\s+(\w+)\s*\)/.exec(chunk);
            if (param) frames.at(-1).set(param[1], {
                type: 'float', readOnly: true, at: offset + param.index + param[0].lastIndexOf(param[1])
            });
        } else if (match[0] === '}') {
            if (frames.length > 1) frames.pop();
            loops.pop();
            if (frames.length === 1) { enclosing = undefined; event = false; }
        } else {
            const start = /^\s*for\s*\(\s*(?:(int|float|string|bool|Vector3)\s+(\w+)\s*=)?/.exec(chunk);
            if (start) {
                forHeader = { type: start[1], name: start[2], at: offset + start[0].lastIndexOf(start[2]) };
            }
            const decl = /^\s*(?:expose\s*\([^)]*\)\s*)?(const\s+)?(int|float|string|bool|Vector3)\s+([a-zA-Z_]\w*)\s*=/.exec(chunk);
            if (decl) frames.at(-1).set(decl[3], {
                type: decl[2], readOnly: !!decl[1], at: offset + decl[0].lastIndexOf(decl[3])
            });
        }
        offset = match.index + 1;
    }
    const vars = new Map();
    for (const scope of frames) for (const [key, value] of scope) vars.set(key, value);
    if (forHeader?.name) vars.set(forHeader.name, forHeader);
    return { vars, globals: frames[0], userFunctions, event, enclosing, inside, code, current: code.slice(offset), top: frames.length === 1, loop: loops.includes(true) };
}

function activeCall(code) {
    const calls = [];
    for (const m of code.matchAll(/\b(\w+)\s*\(|[(),]/g)) {
        if (m[0].endsWith('(')) calls.push({ name: m[1], index: 0 });
        else if (m[0] === ')') calls.pop();
        else if (calls.length) calls.at(-1).index++;
    }
    return calls.at(-1);
}
module.exports = { types, directions, functions, contextAt, activeCall };
