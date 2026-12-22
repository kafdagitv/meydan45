# Meydan 45

İki kişilik, gerçek zamanlı fotoğraf düellosu. İki oyuncu aynı konuda sırayla ekrandaki fotoğrafı bilmeye çalışır. Her oyuncunun 45 saniyesi ve 2 pas hakkı vardır; süresi önce biten kaybeder.

- `client/`: React + Vite + Tailwind CSS arayüzü (Render Static Site)
- `server/`: Node.js + Express + Socket.IO oyun sunucusu (Render Web Service)
- `server/konular/`: konu listeleri, bkz. [OKU.md](server/konular/OKU.md)
- `server/fotograflar/`: elle eklenen fotoğraflar (klasör adı konu, dosya adı cevap)
- `render.yaml`: iki servis ve PostgreSQL için Render tanımı
- `client/scripts/topics.mjs`: derlemede konu listesini ve kapak fotoğraflarını hazırlar

## Yerelde çalıştırma

```
cd server && npm ci && npm run photos && npm run dev      # 3001 portu; DATABASE_URL isteğe bağlı
cd client && npm ci && npm run dev      # http://localhost:5173
```

`server` içinde `npm test` kuralları iki gerçek bağlantıyla dener, `PHOTOS_FAKE=1 npm run photos` internetsiz çalışmak için sahte fotoğraf üretir.

## Ortam değişkenleri

| Servis | Değişken | Açıklama |
| --- | --- | --- |
| server | `DATABASE_URL` | PostgreSQL adresi. Yoksa fotoğraf listesi dosyadan okunur, yarım maçlar yeniden başlatmada saklanmaz. |
| server | `CLIENT_ORIGIN` | İsteğe bağlı: bağlantıya izin verilen site adresi. |
| client | `VITE_SERVER_URL` | Oyun sunucusunun adresi (derleme sırasında okunur). |

## Ücretsiz Render katmanı

- Oyun sunucusu 15 dakika boş kalınca uyur; ilk giriş bir dakikayı bulabilir. Arayüz bunu ekranda söyler.
- Ücretsiz PostgreSQL oluşturulduktan 30 gün sonra kapanır. Oyun o durumda da dosyadaki listeyle çalışır. Yeni veritabanı bağlandığında tablolar kendiliğinden kurulur.

## Fotoğraflar

Yayın sırasında `npm run photos` fotoğrafları Wikipedia'dan indirir, küçültür ve lisans bilgisini saklar; liste sitede `/kaynaklar` adresindedir.
