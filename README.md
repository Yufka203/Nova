# Nova Engine

**[Nova Editor 0.1](Editor/README.md)** ile 3D sahne oluştur, Nova betiği bağla ve sonucunu canlı olarak dene. Windows'ta proje kökündeki **Nova Editor.cmd** dosyasını aç. Örnek sahnede **F5** ile başla, **WASD** ile hareket et ve **Esc** ile düzenlemeye dön.

[![Nova 3D sahne editörü](Docs/Nova-Editor.png)](Editor/README.md)

**[3D fizik](Editor/README.md#3d-fizik)** için **Dosya → Fizik örneği** sahnesini aç. Özellikler panelinden Rigidbody, Box Collider ve Sphere Collider ekleyebilir, Nova ile kuvvet uygulayıp temasları izleyebilirsin.

## Nova v0.2

Nova, oyun mantığını C# benzeri bir sözdizimiyle yazmak için geliştirilen bir betik dilidir. C++20 çalışma zamanı kaynak kodu bir kez derler. Her oyun nesnesi aynı komutları kullanırken kendi değişkenlerini, girdilerini ve olaylarını saklar.

```nova
expose(0, 12) float speed = 3;
Vector3 position = Vector3.Zero;

on frame(float dt) {
    position += Vector3.Forward * speed * dt;
    print(position);
}
```

Bu örnek saniyede üç birim ileri gider. VS Code'daki dişli düğmesiyle hızı değiştirip aynı dosyayı tekrar çalıştırabilirsin.

[**Dil ve motor kılavuzu**](Docs/Nova-v0.2.md) · [**C++ arayüzü**](Language/Runtime/Nova.hpp) · [İlk dil tasarımı](Docs/Nova-v0.1.md)

## Windows'ta derleme

Visual Studio'nun C++ masaüstü araçları, Windows SDK ve CMake ile Developer PowerShell'de proje kökünden çalıştır. Python 3 kuruluysa ek testler de etkinleşir.

```powershell
cmake -S . -B build
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
.\build\Release\nova.exe Examples\IlkProgram.nova
```

İlk program sırasıyla `Nova`, `1` ve `30` yazar.

## Deneyebileceğin örnekler

| Örnek | Neyi gösterir? |
|---|---|
| [Combat.nova](Examples/Combat.nova) | Zırh, hasar, can sınırı ve oyun sonu |
| [MovingPlatform.nova](Examples/MovingPlatform.nova) | Saniye cinsinden hareket, ayarlanabilir hız |
| [Patrol.nova](Examples/Patrol.nova) | Dört hedef, dönüş, sabit fizik adımı ve hedefe varış |
| [Player.nova](Examples/Player.nova) ve [Host.cpp](Examples/Host.cpp) | Çapraz yürüyüş, zıplama, yere iniş ve motora olay gönderme |

```powershell
.\build\Release\nova.exe Examples\Combat.nova
.\build\Release\nova.exe --frames 4 --dt 0.5 --set speed=6 Examples\MovingPlatform.nova
.\build\Release\nova.exe --frames 300 --events --watch position Examples\Patrol.nova
.\build\Release\nova_host.exe Examples\Player.nova
```

Son komut grafik penceresi açmadan 120 FPS ve 60 Hz fizik ile iki saniyeyi simüle eder. Bir zıplama, bir iniş ve toplam sekiz birimlik yatay hareket beklenir.

## VS Code

Windows'ta `code` komutu ve Catppuccin Perfect Icons eklentisi kurulu olmalı. Release derlemesinden sonra PowerShell 7 ile `.\Tools\VSCode\Install.ps1` çalıştır. VS Code'da **Developer: Reload Window** komutunu seç. Kurulum, derlenmiş Nova yürütücüsünü ve yerel Mocha simgelerini eklentiye kopyalar. Kaynak veya eklenti kodunu güncellediğinde bu adımları tekrarla.

| Kısayol veya komut | İşlev |
|---|---|
| **Ctrl+F5** veya ▶ | Açık metni kaydetmeden çalıştırır. Sonuç **Output → Nova** panelindedir. |
| **Ctrl+Space** | Kapsamdaki değişkenleri, fonksiyonları ve üyeleri önerir. |
| **Ctrl+Shift+Space** | Fonksiyon parametrelerini gösterir. |
| **F12** | Yerel değişkenin veya fonksiyonun tanımına gider. |
| **Ctrl+.** | Eksik noktalı virgül için hızlı düzeltme önerir. |
| **Nova: Oyun Alanlarını Düzenle** | `expose` değerlerini dosya bazında saklar veya sıfırlar. |

Canlı denetim kodu çalıştırmadan ilk hatayı kırmızı çizgi ve **Problems** panelinde gösterir. Çalışma zamanı hataları çalıştırırken bildirilir. Eklenti çalıştırmayı 10 saniye ve 4 MiB çıktı ile sınırlar.

### Girdi simülasyonu

Örneğin `Player.nova` için çalışma alanı ayarlarında şu değerleri kullanabilirsin. Bu ayarlar açık çalışma alanındaki tüm Nova dosyalarına uygulanır.

```json
{
  "nova.frames": 120,
  "nova.fps": 60,
  "nova.fixedFps": 60,
  "nova.axes": { "horizontal": 1 },
  "nova.buttons": ["jump"],
  "nova.showEvents": true
}
```

Varsayılan çalışma bir kare sürer. Komut satırı ve VS Code sabit girdi simüle eder. Canlı girdi C++ uygulamasından gelir.

## Projenin kapsamı

Bu sürümde 3D sahne editörü, GLB içe aktarma, sahne kaydı, Nova betik desteği, komut satırı araçları, bellek içi sanal makine, C++ motor bağlantısı ve VS Code eklentisi bulunur. Çarpışma motoru ve bağımsız oyun dışa aktarma henüz yoktur.
