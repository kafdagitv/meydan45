# Soru ekleme

Her `.txt` dosyasında bir veya daha fazla alan bulunur:

```
@id uzay                      ← alanın değişmeyen kimliği (küçük harf, tire)
@ad Uzay ve Astronomi         ← ekranda görünen ad
? Simgesi {} olan element?    ← soru kalıbı; {} yerine satırdaki ifade gelir
1 H = Hidrojen
? -                           ← kalıbı kapat, sorular tam metin yazılır
2 Uzaya çıkan ilk köpek? = Laika | layka
3 Uzayda yürüyen ilk insan? = *Aleksey Leonov
```

- Baştaki sayı zorluktur: 1 kolay, 2 orta, 3 zor.
- `|` ile ayrılanlar da doğru sayılır. Türkçe karakter, büyük harf ve küçük yazım hataları zaten hoş görülür.
- `*` kişi adıdır; soyadı tek başına da kabul edilir.
- `A~B = C`: A'nın diğer adları (yalnızca `@ters` alanlarında cevap olarak kullanılır).
- `@ters baskentler`: başka alandaki soru-cevap çiftlerini ters çevirir.

Kontrol için `npm run check`. Sunucu açılınca değişiklikleri veritabanına kendisi işler.
Veritabanındaki `questions` tablosuna elle eklenen satırlar (`source = 'custom'`) korunur ve 10 dakika içinde oyuna girer.
