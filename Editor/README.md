# Nova Editor 0.1

Windows'ta 3D sahneler oluşturmak ve Nova betiklerini denemek için masaüstü editörü. Arayüz Electron, görünüm Three.js, kod düzenleyici CodeMirror ve çalışma zamanı [Nova v0.2](../Docs/Nova-v0.2.md) kullanır.

![Nova Editor içinde Gökyüzü Adası](../Docs/Nova-Editor.png)

## İlk açılış

1. Node.js ve npm, Visual Studio C++ masaüstü araçları, Windows SDK ve CMake kurulu olmalı. Geliştirme sırasında Node.js 24 ve Visual Studio 2026 kullanıldı.
2. Proje kökündeki **Nova Editor.cmd** dosyasına çift tıkla. İlk kurulumda bağımlılıkların ve Electron'un indirilmesi için internet gerekir.
3. **Gökyüzü Adası** açılır. **İzci** seçiliyken sağdaki `speed` değerini değiştir. **F5** ile çalıştır. **WASD** ile hareket et, **Boşluk** tuşuyla yüksel. **Esc** ile düzenlemeye dön.
4. **Ctrl+S** ile sahneyi kaydet. Bir sonraki açılışta **Ctrl+O** ile `.novascene` dosyasını seç.

Kodu güncelledikten sonra bağımlılıkları ve yerel yürütücüleri yenilemek için proje kökünde PowerShell ile `.\Editor\Setup.ps1` çalıştır. Başlatıcı daha önce oluşturulan yürütücüleri tekrar kullanır.

## Sahneyle çalışma

| İşlem | Kontrol |
|---|---|
| Seç, taşı, döndür, ölçekle | Q, W, E, R |
| Kamerayı döndür, kaydır, yaklaş | Fareyle sürükle, Shift ile sürükle, tekerlek |
| Seçime odaklan, ilk açıya dön | F veya çift tık, Görünüm → İlk açı |
| Eksen görünümü | Sağ üstteki X, Y, Z noktaları |
| Izgara ve adımlı dönüşüm | G ve X. Adımlar 0,5 birim, 15 derece ve 0,1 ölçektir. |
| Nesne ekle | Ekle menüsü veya varlık küçük resmine çift tık. Modeli sahneye de sürükleyebilirsin. |
| Çoğalt, sil | Ctrl+D, Delete |
| Geri al, yinele | Ctrl+Z, Ctrl+Y |
| Sahneyi genişlet | Tab |
| Kameradan bak | Oyun sekmesi |
| Oynat, durdur | F5, Esc. Duraklatıldıktan sonra tek kare 1/60 saniye ilerler. |

**Ana Kamera** nesnesini seçip **Görünüme hizala** ile oyun kamerasını düzenleyici açısına taşı. **Güneş Işığı** konumu ışığın geliş yönünü belirler. Oyun önizlemesi perspektif kamera kullanır.

## Nova bağlantısı

Nesne seçip **Nova betiği ekle** veya **Kodu düzenle** düğmesini kullan. Kod alanında **Ctrl+Space** öneri listesini açar. Yazarken ilk derleme hatası gösterilir. **Uygula** veya **Ctrl+S** değişikliği sahnenin bellekteki kopyasına aktarır. Dosyayı güncellemek için düzenleyiciden çıkıp sahneyi kaydet.

**İçe aktar** mevcut bir `.nova` dosyasını kopyalar. Varlıklar bölümündeki bir betiği başka bir nesnenin hiyerarşi satırına sürükleyebilirsin. Aynı betiğin kodu paylaşılır. Her nesne kendi değişkenlerini ve `expose` değerlerini tutar. Betik düzenleyicisindeki **Dışa aktar** bağımsız bir `.nova` dosyası yazar.

```nova
expose(0, 180) float speed = 45;
Vector3 rotation = Vector3.Zero;

on frame(float dt) {
    rotation.y += speed * dt;
}
```

Bu örneği bir küpe bağladığında küp Y ekseninde döner. Motor şu isteğe bağlı dosya düzeyi değişkenleri her kare sonunda okur.

| Nova değişkeni | Sahneye uygulanışı |
|---|---|
| `Vector3 position` | Düzenleme konumuna eklenir. Başlangıç değeri `Vector3.Zero`. |
| `Vector3 rotation` | Düzenleme açılarına derece olarak eklenir. Eksen sırası YXZ. |
| `Vector3 scale` | Düzenleme ölçeğiyle bileşen bazında çarpılır. Başlangıç değeri `Vector3.One`. |

`axis("horizontal")` A/D, `axis("vertical")` S/W ve `button("jump")` Boşluk girişini verir. Three.js görünümünde kamera ileriye doğru −Z yönüne baktığından [Scout.nova](Scout.nova) dikey girdiyi ters çevirir. `print` ve `emit` kayıtları Konsol'da nesne adıyla görünür.

**Oynat** sırasında tek bir yerel C++ işlemi sahnedeki etkin betikleri derler. Aynı kaynak bir kez derlenir. İlk hata oynatmayı durdurur. **Durdur** çalışma kopyalarını atar ve sahneyi başlangıç durumuna getirir.

## 3D fizik

**Dosya → Fizik örneği** ile Fizik Atölyesi'ni aç. **F5** ile başlat, **WASD** ile kutulara çarp ve **Boşluk** ile zıpla. Sağdaki platforma girdiğinde konsolda hedef mesajını görebilirsin. **Esc** başlangıç sahnesini geri yükler.

![Fizik Atölyesi ve özellikler paneli](../Docs/Nova-Physics.png)

Bir modeli seç ve **Özellikler → Fizik bileşeni ekle** menüsünü aç.

- **Box Collider** veya **Sphere Collider** modelin yerel sınırlarına oturur. Merkezi ve boyutları düzenleyebilirsin. Küre yarıçapı en büyük ölçek bileşenini kullanır. Yeşil çizgiler katı yüzeyi, turuncu çizgiler geçişe izin veren tetikleyiciyi gösterir.
- Zemin için yalnızca Collider yeterli. Düşen nesneye ayrıca **Rigidbody** ekle. Kütle kilogram cinsindendir. Sönüm, dönüş kilidi ve yerçekimi ayarları gövdeye aittir. Collider olmadan gövde yüzeylerden geçer. Sekme katsayıları çarpıldığı için sekme istiyorsan iki yüzeyde de sıfırdan büyük değer seç.
- Dinamik gövdenin konumunu ve dönüşünü fizik motoru yönetir. Betiğin `position` ve `rotation` kanallarını kullanmak için **Kinematik** seç. Bu modda kuvvetler gövdeyi etkilemez. Fizik bileşenli nesnelerin ölçeği oynatma başında sabitlenir.
- Simülasyon cannon-es ile 60 Hz çalışır. Birim metredir ve yerçekimi Y yönünde −9,81 m/s² değerindedir. Fizik içeren sahnelerde her adımda Nova'nın `fixed` ve `frame` işleyicileri çalışır. Temas sorguları bir önceki adımın sonucunu okur.

```nova
on fixed(float dt) {
    if (isGrounded() && pressed("jump")) {
        addImpulse(Vector3(0, 6, 0));
    }
    if (triggerEnter()) { print("Hedef"); }
}
```

| Nova fonksiyonu | Etkisi |
| --- | --- |
| `addForce(Vector3)`, `addImpulse(Vector3)` | Bir adım için kuvvet (N) veya anlık itki (N·s) uygular. |
| `bodyVelocity()`, `setVelocity(Vector3)` | Dünya koordinatlarında hızı okur veya ayarlar (m/s). |
| `isGrounded()` | Alttan destekleyen katı bir yüzey varsa doğru döner. |
| `collisionEnter()`, `collisionStay()`, `collisionExit()` | Herhangi bir katı temasın başladığını, mevcut olduğunu veya bittiğini bildirir. |
| `triggerEnter()`, `triggerStay()`, `triggerExit()` | Aynı sorguları tetikleyici örtüşmeleri için yapar. |

Komutları `on start` veya `on fixed` içinde kullan. Komut satırı yorumlayıcısı sahne oluşturmaz. C++ uygulamaları `Instance::setPhysics` ve `Instance::onPhysicsCommand` ile kendi simülasyonlarını bağlayabilir.

Her nesne tek Collider kullanır. Temaslar nesne bazında doğru/yanlış döner. Sürekli çarpışma algılama yoktur, çok hızlı nesneler ince yüzeyleri aşabilir.

## Dosya biçimi ve sınırlar

- `.novascene` sürüm 1, JSON biçimindedir. Nesneler, betikler, alan ayarları ve içe aktarılan model verileri aynı dosyada saklanır. Harici dosya değişiklikleri izlenmez.
- Statik GLB 2.0 modelleri desteklenir. Dokuları ve geometriyi aynı GLB dosyasına göm. İskelet, animasyon oynatma, harici dosyalar ve ek çözücü gerektiren sıkıştırma biçimleri desteklenmez.
- Sahne 24 MiB, 500 nesne, 64 model ve 100 betikle sınırlıdır. Nesne başına bir betik bağlanır. GLB verisi Base64 olarak saklandığından sahnede daha fazla alan kaplar.
- Bu sürümde sahne listesi düzdür. Ebeveyn-çocuk dönüşümleri ve bağımsız oyun paketi dışa aktarma henüz yoktur.

## Geliştirici komutları

Developer PowerShell içinde proje kökünden çalıştır.

```powershell
cmake -S . -B build
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
Set-Location Editor
npm.cmd ci
npm.cmd test
npm.cmd start
```

`npm.cmd test` çalışma zamanı protokolünü, alanları, hareketi, hata durumlarını ve arayüzü sınar. Test sahnesi ile ekran görüntüleri `build` altında oluşturulur. `code-editor.js` veya VS Code dil tanımları değiştiğinde `npm.cmd run prepare` ile kod düzenleyicisini yeniden derle.
