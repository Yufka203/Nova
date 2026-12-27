# Nova dil tasarımı · v0.1

**Nova Engine** · `.nova` · Taslak 01 · Uygulama öncesi

Nova, Nova Engine için tasarlanan statik tipli bir programlama dilidir. C# bilen biri değişken tanımlarını, ifadeleri ve ileride bileşen sınıflarını kolayca okuyabilmelidir. İlk hedef, tek bir dosyayı motor açılmadan derleyip çalıştırmaktır. İlk motor entegrasyonu 3D sahnede yapılacak, 2D desteği ardından gelecektir.

**Karar durumu.** Motor ve dil adı, dosya uzantısı, C# benzeri yapı ve 3D önceliği kesinleşti. Bölüm 1–7, ilk uygulama için önerilen kuralları tanımlar. Bölüm 8 gelecekteki tasarımı gösterir. Örnek çıktılar test beklentileridir.

## 1. İlk program

[IlkProgram.nova](../Examples/IlkProgram.nova)

```nova
string name = "Nova";
int version = 1;

int a = 10;
int b = 20;
int result = a + b;

print(name);
print(version);
print(result);
```

Beklenen standart çıktı

```text
Nova
1
30
```

Bir dosya bir programdır. Derleyici önce dosyanın tamamını denetler. Başarılı olursa sanal makine ilk deyimden başlayarak sırayla ilerler ve dosya sonunda durur. Boş program geçerlidir. Giriş için `Main` gerekmez.

## 2. Kaynak metin ve sözcükler

- Kaynak UTF-8 olarak okunur. Başlangıçtaki isteğe bağlı BOM atlanır. LF ve CRLF tek satır sonu sayılır.
- Boşluk, sekme ve satır sonları sözcükleri ayırabilir. Satır sonu deyimi bitirmez. Her deyim `;` ile biter.
- `//` satır sonuna veya dosya sonuna kadar yorum başlatır. Dizge içindeki `//` metnin parçasıdır. Blok yorumları sonraki sürümlere bırakılmıştır.
- Tarayıcı her konumda en uzun geçerli sözcüğü alır. Bir adı tamamen okuduktan sonra anahtar sözcük olup olmadığına bakar. Örneğin `intensity` tek bir addır.
- Büyük ve küçük harf ayrımı vardır. `score` ve `Score` farklı değişkenlerdir.

| Sözcük türü | Kural |
|---|---|
| Ad | İlk karakter ASCII harf veya `_`, devamında ASCII harf, rakam veya `_` |
| Ayrılmış sözcükler | `int`, `float`, `bool`, `string`, `true`, `false`, `print` |
| Tam sayı | Bir veya daha fazla ASCII rakamı, daima onluk taban |
| Ondalıklı sayı | Noktanın iki yanında en az bir rakam, örneğin `0.5` |
| Dizge | Çift tırnaklar arasında tek satırlık Unicode metin |
| İşleçler | `+` `-` `*` `/` `%` `=` |
| Ayraçlar | `(` `)` `;` |
| Dosya sonu | Tarayıcı bir adet `EOF` üretir |

Sayıdaki işaret ayrı bir işleçtir. `-2.5` iki sözcüktür. Üs gösterimi ve `f` eki desteklenmez. Dizgede yalnızca `\"`, `\\`, `\n`, `\r` ve `\t` kaçışları geçerlidir. Türkçe metin doğrudan yazılabilir.

### Tarayıcı için ilk kabul testi

```nova
int x = 10 + 5; // toplam
```

Sonunda satır sonu olmayan bu girdinin beklenen sözcükleri ve başlangıç sütunları

```text
INT@1  IDENT(x)@5  ASSIGN@7  INT_LITERAL(10)@9
PLUS@12  INT_LITERAL(5)@14  SEMICOLON@15  EOF@26
```

## 3. Sözdizimi

Aşağıdaki EBNF gösteriminde tırnaklar kaynak metinde birebir yazılan karakterleri, süslü parantezler sıfır veya daha çok tekrarı, dik çizgi seçenekleri gösterir. `IDENT` ve sabit değerler Bölüm 2'de tanımlanır.

```ebnf
program     = { statement }, EOF ;
statement   = declaration | assignment | output ;
declaration = type, IDENT, "=", expression, ";" ;
type        = "int" | "float" | "bool" | "string" ;
assignment  = IDENT, "=", expression, ";" ;
output      = "print", "(", expression, ")", ";" ;
expression  = sum ;
sum         = product, { ("+" | "-"), product } ;
product     = unary, { ("*" | "/" | "%"), unary } ;
unary       = ("+" | "-"), unary | primary ;
primary     = INT_LITERAL | FLOAT_LITERAL | STRING_LITERAL
            | "true" | "false" | IDENT | "(", expression, ")" ;
```

Parantezler gruplamayı belirler. Ardından tekli işaretler, çarpma grubu ve toplama grubu gelir. İkili işleçler aynı öncelikte soldan birleşir. Örneğin `12 / 3 * 2` sonucu `8` olur. Atama bir deyimdir. `a = b = 1;` geçersizdir.

## 4. Tipler ve değişkenler

| Tip | Değer alanı | Örnek |
|---|---|---|
| `int` | İşaretli 32 bit tam sayı, −2³¹ ile 2³¹−1 arası | `int lives = 3;` |
| `float` | IEEE 754 binary32, yalnızca sonlu değerler | `float speed = 4.5;` |
| `bool` | `true` veya `false` | `bool ready = true;` |
| `string` | Değiştirilemeyen Unicode metin | `string title = "Gökyüzü";` |

Dosyada tek kapsam vardır. Her değişken ilk değerini almak zorundadır. Ad, bildirim tamamlandığında görünür olur ve dosya sonuna kadar geçerlidir. Aynı ad ikinci kez tanımlanamaz. `int x = x + 1;` geçersizdir. Sonraki bir deyimde `x = x + 1;` geçerlidir.

Bir değişkenin tipi sabittir. Tek örtük dönüşüm `int` → `float` yönündedir. Bildirimde, atamada ve karışık sayısal işlemlerde uygulanır. Büyük tam sayılarda hassasiyet kaybı olabilir. `bool` sayıya dönüşmez. `null`, `var` ve açık tip dönüşümü v0.1 kapsamı dışındadır.

## 5. İşlemler ve çıktı

İfadeler soldan sağa değerlendirilir. Her ara sonucun tipi kendi işlenenlerinden belirlenir.

| İşlem | Geçerli işlenenler | Sonuç |
|---|---|---|
| Tekli `+`, `-` | Sayı | Aynı tipte değer veya ters işaretlisi |
| `+`, `-`, `*`, `/` | İki sayı | İkisi de `int` ise `int`, aksi hâlde `float` |
| `%` | İki `int` | Kalan, sıfır değilse bölünenle aynı işarette |
| `+` | İki `string` | Birleştirilmiş dizge |

Tablo dışındaki birleşimler tip hatasıdır. Tam sayı bölmesi sıfıra doğru keser. Örneğin `float a = 5 / 2;` önce `2` üretir, sonra `2.0` olarak saklar. `float b = 5 / 2.0;` ise `2.5` üretir.

- Tam sayı sabitlerinin üst sınırı 2147483647'dir. Doğrudan tekli eksiyle kullanılan `-2147483648` özel olarak kabul edilir.
- Ondalıklı sabitler, dönüşümler ve kayan nokta işlemleri en yakına, eşit uzaklıkta çift olana yuvarlanır. Aralık dışı sabitler derleme hatasıdır.
- Tam sayı taşması ve sonlu olmayan işlem sonuçları çalışmayı durdurur. En küçük `int` değerinin `-1` ile bölümü taşar, aynı değerlerin kalan işlemi `0` üretir.
- Sıfıra bölme ve sıfırla kalan alma çalışma zamanı hatasıdır. Bu kural `0.0` ve `-0.0` için de geçerlidir.

`print` tek bir değer alır ve sonuna LF ekler. Dizgeler tırnaksız, mantıksal değerler küçük harfle, tam sayılar onluk olarak yazılır. `float` için aynı binary32 değerine geri okunan en kısa ondalık gösterim kullanılır. Ondalık ayracı noktadır. Üs içermeyen tam değerlerde `.0` eklenir. Her iki sıfır da `0.0` yazılır.

## 6. Hata bildirimi

Hata iletisi dosya adını, 1'den başlayan satır ve sütunu, kalıcı hata kodunu ve anlaşılır bir açıklamayı içerir. Sütunlar Unicode kod noktalarını sayar. Sekme bir sütundur.

```text
Player.nova:1:10 [N303] 'hp' için int bekleniyordu, string bulundu.
```

Bu örnekte kaynak `int hp = "100";` ve işaretlenen konum açılış tırnağıdır.

| Kod | Aşama | Örnek girdi ve neden |
|---|---|---|
| N101 | Tarama | `int @x = 1;` tanınmayan karakter |
| N102 | Tarama | `print("Merhaba);` kapanmamış dizge |
| N103 | Tarama | `print("\q");` geçersiz kaçış |
| N201 | Ayrıştırma | `int x = 1` eksik noktalı virgül |
| N202 | Ayrıştırma | `print();` beklenen ifade yok |
| N203 | Ayrıştırma | Yerel uygulamada ifade ağacı 128 seviyeyi aşıyor |
| N301 | Ad çözümleme | `print(hp);` tanımsız ad |
| N302 | Ad çözümleme | `int x = 1; int x = 2;` yinelenen bildirim |
| N303 | Tip denetimi | `int x = 1.5;` uyumsuz atama |
| N304 | Tip denetimi | `print(true + 1);` geçersiz işleç |
| N305 | Sabit denetimi | `print(2147483648);` sınır dışı değer |
| N401 | Çalışma | `print(1 / 0);` sıfıra bölme |
| N402 | Çalışma | `print(2147483647 + 1);` taşma |

Derleme hatasında hiçbir deyim çalışmaz. Çalışma zamanı hatasında önceki çıktılar korunur ve sonraki deyimler çalışmaz. Hatalar standart hata akışına yazılır. Çıkış kodu başarıda 0, derleme hatasında 1, çalışma zamanı hatasında 2 olur.

## 7. Uygulama ve doğrulama

Önerilen akış, UTF-8 kaynak → sözcükler → soyut sözdizimi ağacı (AST) → ad ve tip denetimi → bayt kodu → yığın tabanlı sanal makinedir. Her sözcük kaynakta kapladığı aralığı taşır. AST ve bayt kodu bu bilgiyi korur. Böylece sanal makine sıfıra bölme hatasını kaynak dosyadaki `/` işlecinde gösterebilir.

`int x = 10 + 5; print(x);` için örnek komut dizisi

```text
PUSH_INT 10
PUSH_INT 5
ADD_INT
STORE 0
LOAD 0
PRINT
HALT
```

Burada değişken tablosunun 0 numaralı yuvası `x` için ayrılır. Komut adları örnektir. Bayt kodunun ikili biçimi ayrı bir uygulama kararıdır.

### v0.1 kabul ölçütleri

Her satır bağımsız bir dosyadır. Çıktı sütununda her değer ayrı bir satırı gösterir.

| Program | Beklenen çıktı | Hata |
|---|---|---|
| `print(2 + 3 * 4);` | `14` | Yok |
| `print((2 + 3) * 4);` | `20` | Yok |
| `int x = 7; x = x - 2; print(x);` | `5` | Yok |
| `print(-7 / 3); print(-7 % 3);` | `-2`, `-1` | Yok |
| `float t = 5 / 2; print(t); print(5 / 2.0);` | `2.0`, `2.5` | Yok |
| `print("Üs" + " // 3D");` | `Üs // 3D` | Yok |
| `bool ready = true; print(ready);` | `true` | Yok |
| `print(1); print(y);` | Çıktı yok | N301 |
| `print(1); print(2 / 0); print(3);` | `1` | N401 |

İlk sürüm, Bölüm 1'deki programı, tarayıcı örneğini, hata tablosunu ve bu testleri geçtiğinde tamamlanır. Koşullar, karşılaştırmalar, döngüler, kullanıcı fonksiyonları, diziler ve sınıflar sonraki sürümlerde ele alınır.

## 8. Nova Engine ile 3D geliştirme · Gelecek taslağı

**Bu bölümdeki kod v0.1 ile çalışmaz.** Amaç, ilerideki dil kararlarını somut bir oyun davranışı üzerinden sınamaktır.

Bir sahne tasarımcısı, platformun hızını kodu açmadan değiştirebilsin. Programcı da her karede geçen süreyi açıkça görsün.

```nova
class MovingPlatform : Component
{
    expose(0.0, 12.0) float speed = 3.0;

    on frame(float dt)
    {
        transform.position += Vector3.Forward * speed * dt;
    }
}
```

| Öneri | Davranış |
|---|---|
| `expose(min, max)` | Alanı Inspector'da aralıklı bir denetimle gösterir. Her nesnenin değeri sahneye ayrı kaydedilir. Alanın kod içindeki erişim düzeyi değişmez. |
| `on frame(float dt)` | Etkin bileşende her görüntü karesinde bir kez çağrılır. Motor, geçen oyun süresini saniye cinsinden verir. İmza derleme sırasında denetlenir. |
| `Vector3.Forward` ve `transform` | Motor kütüphanesi dünya uzayındaki ileri birim vektörü ve nesnenin dönüşümünü sağlar. |

Önerilen editör kuralına göre alt sınır üst sınırı aşamaz ve başlangıç değeri aralık içinde olmalıdır. Aralık Inspector girişlerini sınırlar. Kod içindeki atamalar otomatik olarak kırpılmaz.

**İlk 3D kabul senaryosu.** Aynı betiği iki platforma ekle. Inspector'da hızları 3 ve 6 birim/saniye yap. Sahneyi kaydedip aç. İki saniyelik oyun süresinde platformlar başlangıç noktalarından ileri yönde yaklaşık 6 ve 12 birim ilerlemeli. Deneyi 30 ve 60 kare/saniye ile tekrarla. Böylece nesneye özgü kayıt ve kare hızından bağımsız hareket birlikte sınanır.

### Geliştirme sırası

1. **v0.1** — Tek dosyada tipli ifadeler, değişkenler, çıktı ve hata raporlama.
2. **Kontrol akışı** — Karşılaştırmalar, mantıksal işleçler, blok kapsamı, koşullar ve döngüler.
3. **Kodun yeniden kullanımı** — Fonksiyonlar, diziler, sınıflar ve nesne ömrü.
4. **3D entegrasyonu** — Bileşenler, vektör işlemleri, sahne kaydı, Inspector ve kare olayları.
5. **2D entegrasyonu** — Aynı bileşen yaşam döngüsüyle `Vector2`, 2D dönüşümler ve sprite desteği.

3D entegrasyonundan önce koordinat sistemi, fizik güncellemesinin zamanlaması ve sahne dosyalarında yeniden adlandırılan alanların nasıl taşınacağı kararlaştırılmalıdır.
