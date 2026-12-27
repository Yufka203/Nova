# Nova v0.2 · Dil ve motor kılavuzu

Bu belge [v0.1 tasarımının](Nova-v0.1.md) üzerine gelen kuralları ve çalışan C++ arayüzünü açıklar. v0.1 belgesinin sonundaki sınıf tabanlı bileşen örneği gelecek taslağıdır. v0.2'de bir dosya, paylaşılabilir tek bir betiktir.

## Olay sırası

1. `Script` kaynağı tarar, sözdizimi ağacını oluşturur, tipleri denetler ve bellekte komut dizileri üretir. Bu sırada Nova kodu çalışmaz.
2. `Instance` dosya düzeyindeki bildirim ve deyimleri bir kez çalıştırır. Her örneğin ayrı değişkenleri ve rastgele sayı üreticisi vardır.
3. Motor `setField`, `setAxis` ve `setButton` ile ilk değerleri verir. Başlangıçta bu ayarlara bağlı hesapları `on start()` içine koy.
4. `start()` bir kez çalışır. İlk `frame`, `fixed` veya `advance` çağrısı da gerekirse başlangıcı çağırır.
5. `advance` geçen zamanı biriktirir. Yeterli süre oluşunca sıfır veya daha fazla `on fixed(float dt)`, ardından bir `on frame(float dt)` çalışır. Her olay dosyada en fazla bir kez tanımlanır. Parametre adı serbesttir, değeri salt okunur ve saniye cinsindendir.

```nova
expose(0, 20) float speed = 5;
Vector3 position = Vector3.Zero;

on start() {
    print("Başlangıç hızı " + toString(speed));
}

on fixed(float step) {
    position.x += axis("horizontal") * speed * step;
    if (pressed("jump")) { emit("jump", position); }
}

on frame(float dt) {
    print(position);
}
```

`expose(min, max)` yalnızca dosya düzeyinde, sayı sabitiyle başlatılan bir `float` alanını açar. Sınırlar dahildir. Betiğin kendi atamaları otomatik kırpılmaz. VS Code'da saklanan ayarlar, C++ örneğine veya başka bir dosyaya kendiliğinden aktarılmaz.

## Tipler ve akış

- `int` işaretli 32 bit, `float` sonlu binary32, `bool` mantıksal, `string` UTF-8 metin, `Vector3` üç adet float bileşendir. Tek örtük sayısal dönüşüm `int` → `float` yönündedir.
- `const` değişkenleri ve bunların vektör bileşenleri değiştirilemez. İç blokta aynı adla yeni bir yerel değişken tanımlanabilir. Aynı kapsamda iki bildirim yapılamaz.
- Yorumlar `//` veya iç içe geçmeyen `/* ... */` biçimindedir. Koşullar mutlaka `bool` olmalı ve gövdeler süslü parantez kullanmalıdır.
- İşlem önceliği yüksekten düşüğe alan erişimi ve çağrı, tekli `! + -`, `* / %`, `+ -`, `< <= > >=`, `== !=`, `&&`, `||` şeklindedir. Mantıksal işleçlerin sağ tarafı yalnızca gerektiğinde çalışır. Derleyici her iki tarafı da denetler.
- `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `i++` ve `i--` deyimdir. `print(i++)` geçersizdir. Vektörlerin `.x`, `.y`, `.z` bileşenlerine ayrı ayrı yazılabilir.
- `if / else if / else`, `while` ve `for` desteklenir. `for` başlığında başlangıç bildirimi veya atama, koşul ve güncelleme zorunludur. `continue` önce güncellemeye gider. `break` en içteki döngüyü bitirir.

```nova
int total = 0;
for (int i = 0; i < 5; i++) {
    if (i == 2) { continue; }
    total += i;
}
print(total); // 8
```

## Fonksiyonlar

Parametreler değer olarak geçer. Fonksiyon dosya düzeyinde tanımlanır. Kendisini çağırabilir ve kendisinden önceki bildirimleri görebilir. Olay gövdeleri bütün üst düzey bildirimlerden sonra derlenir. Aşırı yükleme yoktur. Dönüş tipi `void` ise `return;` kullanılabilir. Diğer tiplerde tüm yolların değer döndürmesi gerekir. Derleyici döngünün kesinlikle çalışacağını varsaymaz.

```nova
float falloff(float distanceToTarget, float radius) {
    if (radius <= 0) { return 0; }
    return 1 - smoothstep(0, radius, distanceToTarget);
}
print(falloff(2, 4)); // 0.5
```

## Oyun matematiği

| Çağrı | Davranış |
|---|---|
| `Vector3(x,y,z)` | Sabitler `Vector3.Zero`, `.One`, `.Right` (+X), `.Up` (+Y), `.Forward` (+Z) |
| `length(v)`, `distance(a,b)`, `normalize(v)` | Sıfır vektörünü normalleştirmek sıfır verir. |
| `dot(a,b)`, `cross(a,b)`, `reflect(v,normal)` | Skaler ve vektörel çarpım, yüzeyden yansıma. Normal sıfır olamaz. |
| `rotateY(v,angle)`, `atan2(y,x)` | Açı radyandır. Pozitif çeyrek dönüş +Z yönünü +X yönüne taşır. |
| `degrees(x)`, `radians(x)`, `sin(x)`, `cos(x)` | Açı dönüşümleri ve trigonometri |
| `abs(x)`, `min(a,b)`, `max(a,b)`, `clamp(x,low,high)` | Tüm girdiler int ise sonuç int kalır. |
| `sqrt(x)`, `ceil(x)`, `floor(x)`, `round(x)` | Sonuç float. Yarım değerler sıfırdan uzağa yuvarlanır. |
| `lerp(a,b,t)`, `moveTowards(a,b,step)` | Sayı veya vektör. İlkinde t kırpılmaz. İkincisinde adım negatif olamaz ve hedef aşılmaz. |
| `smoothstep(low,high,x)` | Artan sınırlar arasında yumuşak 0–1 geçişi |
| `seed(n)`, `random()`, `randomInt(min,max)` | Aynı derlemede aynı tohumla tekrarlanabilir oyun dizisi. Float için 0 dahil, 1 hariç. Tam sayıda iki uç da dahil. |
| `print(value)`, `toString(value)` | Satır yazma ve metne dönüşüm |

Vektörler birbirleriyle toplanır ve çıkarılır. Bir sayıyla çarpılabilir veya sıfır olmayan bir sayıya bölünebilir. Vektör eşitliği bileşenlerde tam karşılaştırma yapar. Hesaplanan konumları karşılaştırırken genellikle `distance(a,b) < 0.001` gibi bir tolerans kullan.

## C++ uygulamasına bağlama

CMake hedefini `Nova::Runtime` ile bağla ve [Nova.hpp](../Language/Runtime/Nova.hpp) başlığını dahil et. Tam örnek [Host.cpp](../Examples/Host.cpp) içindedir.

```cpp
nova::Script script(source);
nova::Instance player(script);
player.setField("speed", 4.0f);
player.setAxis("horizontal", 1.0f);
player.setButton("jump", true);
player.advance(1.0 / 60.0);
auto position = std::get<nova::Vector3>(player.get("position"));
```

- `fields()` ad, alt ve üst sınır ile varsayılan değeri verir. `get` dosya düzeyindeki bir değişkenin kopyasını döndürür.
- `axis(name)` değeri −1 ile 1 arasındadır. Bilinmeyen eksen sıfırdır. `button(name)` basılı durumu, `pressed(name)` ve `released(name)` değişim anını bildirir. Değişimler kare ve fizik adımı için ayrı saklanır. Bir kareye birden fazla fizik adımı düşerse basış ilk adımda görünür.
- `emit(name,value)` eşzamanlı olarak C++ dinleyicisini çağırır. Değeri daha sonra kullanmak için kopyala. Geri çağrı sırasında aynı nesneyi yeniden çalıştırma veya girdisini değiştirme.
- Motor zaten sabit adım yönetiyorsa `fixed(seconds)` ve `frame(seconds)` çağrılarını kendisi yapabilir. Aynı süre için bunları `advance` ile birlikte kullanma.
- Varsayılan sınırlar olay başına 100.000 komut, 64 iç içe çağrı, 256 sinyal, 1 MiB çıktı ve metin başına 1 MiB'dir. `advance` tek çağrıda en fazla 120 fizik adımı çalıştırır. Sınırlar `nova::Limits` ile ayarlanır. Çalışma hatası o çağrıyı keser. Önceki atamalar ve gönderilmiş olaylar geri alınmaz.

## Komut satırı ve hata ayıklama

```powershell
.\build\Release\nova.exe --check Examples\Player.nova
.\build\Release\nova.exe --fields Examples\Player.nova
.\build\Release\nova.exe --frames 120 --fixed-fps 60 --set speed=4 --axis horizontal=1 --button jump --events --watch position Examples\Player.nova
.\build\Release\nova-lex.exe --ast Examples\Combat.nova
```

`--check` ve `--fields` betiği çalıştırmaz. Varsayılan `--dt` saniyenin 1/60'ıdır. Girdi olarak `-` standart girdiyi seçer. Başarı kodu 0, derleme hatası 1, çalışma hatası 2'dir.

| Kod | Sorun |
|---|---|
| N104 | Kapanmamış blok yorumu |
| N306–N308 | Salt okunur hedef, geçersiz çağrı veya üye, hatalı alan aralığı |
| N309–N311 | Döngü dışında kontrol deyimi, yinelenen olay, eksik veya hatalı dönüş |
| N403–N405 | Komut sınırı, çıktı veya metin sınırı, matematik tanım aralığı |
| N406–N408 | Çağrı derinliği, fizik adımı veya sinyal sayısı sınırı |

Diğer kodlar [v0.1 hata tablosunda](Nova-v0.1.md) bulunur.
