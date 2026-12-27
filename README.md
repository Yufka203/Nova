# Nova Engine · Nova v0.1

Nova araçları C++20 ile yazılmıştır. [Dil tasarımı](Docs/Nova-v0.1.md) sözdizimini açıklar. Yorumlayıcı ad ve tip denetiminden sonra sözdizimi ağacını doğrudan çalıştırır.

## VS Code

Windows'ta önce aşağıdaki Release derlemesini tamamla. VS Code ve Catppuccin Perfect Icons kurulu olmalı. PowerShell 7 içinde `.\Tools\VSCode\Install.ps1` çalıştır. VS Code'da **Developer: Reload Window** komutuyla pencereyi yenile.

**IntelliSense** yazarken anahtar kelimeleri ve önceki bildirimlerdeki değişkenleri tipleriyle önerir. **Ctrl+Space** ile listeyi elle açabilirsin. Örneğin `int health = 100;` satırının ardından `print(hea` yazınca `health` önerilir.

Kaydedilmemiş metin de denetlenir. İlk tarama, sözdizimi, ad veya tip hatası kırmızı çizgi ve **Problems** panelinde gösterilir. Düzelttiğinde sıradaki hata görünür. Denetim programı çalıştırmaz. Sıfıra bölme gibi çalışma zamanı hataları çalıştırırken bildirilir.

Bir `.nova` dosyasında **Ctrl+F5** veya sağ üstteki ▶ düğmesiyle açık metni çalıştır. Kaydedilmemiş değişiklikler de çalışır. Sonuçlar **Output → Nova** panelinde görünür. Çalışma süresi 10 saniye, çıktı sınırı 4 MiB'dir.

Kurulum, Catppuccin Perfect Mocha simgelerini ve derlenmiş yorumlayıcıyı yerel eklentiye kopyalar. Kod değiştiğinde kurulumu tekrarla.

## Windows'ta derleme ve test

Visual Studio Developer PowerShell içinde proje klasöründe çalıştır.

```powershell
cmake -S . -B build
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
.\build\Release\nova.exe --check Examples\IlkProgram.nova
.\build\Release\nova.exe Examples\IlkProgram.nova
```

## Örnek programı inceleme

İlk komut sözcükleri ve konumlarını, ikincisi AST'yi gösterir.

```powershell
.\build\Release\nova-lex.exe Examples\IlkProgram.nova
.\build\Release\nova-lex.exe --ast Examples\IlkProgram.nova
```

Örneğin `int result = a + b;` bildirimi `(declare int result (+ a b))` olarak görünür.
