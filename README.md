# Meydan 45

İki kişilik, gerçek zamanlı bilgi düellosu. Her oyuncunun 45 saniyesi, 2 pas hakkı ve kendine ait bir alanı vardır; süresi önce biten kaybeder.

- `client/`: React + Vite + Tailwind CSS arayüzü (Render Static Site)
- `server/`: Node.js + Express + Socket.IO oyun sunucusu (Render Web Service)
- `server/questions/`: soru havuzu, bkz. [OKU.md](server/questions/OKU.md)
- `render.yaml`: iki servis ve PostgreSQL için Render tanımı

## Yerelde çalıştırma

```
cd server && npm ci && npm run dev      # 3001 portu; DATABASE_URL isteğe bağlı
cd client && npm ci && npm run dev      # http://localhost:5173
```

`server` içinde `npm test` kuralları iki gerçek bağlantıyla dener, `npm run check` soru dosyalarını denetler.

## Ortam değişkenleri

| Servis | Değişken | Açıklama |
| --- | --- | --- |
| server | `DATABASE_URL` | PostgreSQL adresi. Yoksa sorular dosyadan okunur, yarım maçlar yeniden başlatmada saklanmaz. |
| server | `CLIENT_ORIGIN` | İsteğe bağlı: bağlantıya izin verilen site adresi. |
| client | `VITE_SERVER_URL` | Oyun sunucusunun adresi (derleme sırasında okunur). |

## Ücretsiz Render katmanı

- Oyun sunucusu 15 dakika boş kalınca uyur; ilk giriş bir dakikayı bulabilir. Arayüz bunu ekranda söyler.
- Ücretsiz PostgreSQL oluşturulduktan 30 gün sonra kapanır. Oyun o durumda da dosyadaki sorularla çalışır. Yeni veritabanı bağlandığında tablolar ve sorular kendiliğinden kurulur.

## Yapay zekâ ile soru üretimi (ileride)

Oyun motoru soruları yalnızca `QuestionBank` üzerinden alır. Üretilen sorular `questions` tablosuna `source = 'ai'` ile yazılırsa 10 dakika içinde oyuna girer; başka değişiklik gerekmez.
