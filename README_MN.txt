ХАССУУРЬ САН — VOLUNTEER CLUB ВЭБСАЙТ
====================================

Энэ багц нь Хассуурь сангийн дэргэдэх Volunteer Club-ийн вебсайтын эх код юм.
Сайтын боломжууд:
- Клубын өмнө хэрэгжүүлсэн сайн дурын ажлуудыг нийтэд харуулах.
- Удахгүй болох арга хэмжээг нийтэд харуулах.
- Гишүүнчлэлийн хүсэлтийг онлайнаар авах.
- Админ нэвтэрч гишүүнчлэлийн хүсэлтийг харах, зөвшөөрөх/татгалзах.
- Админ сайн дурын ажил, арга хэмжээ, зураг нэмэх/засах/устгах.
- Зургийг Supabase Storage-д хадгалах.

ОДООГИЙН БЭЛЭН БАЙДАЛ
---------------------
- Supabase төсөл үүссэн.
- Project URL болон publishable key-ийг config.js-д тохируулсан.
- Өгөгдлийн сангийн хүснэгтүүд, RLS хамгаалалт, зураг хадгалах bucket үүссэн.
- Өмнө хийсэн 3 ажлын жишээ мэдээллийг өгөгдлийн санд оруулсан.
- Vercel дээр hassuuri-volunteer нэртэй төсөл үүссэн.
- khassuursivolunteer.site домэйныг тухайн Vercel төсөлд нэмсэн.
- САЙТ ХАРААХААР LIVE БОЛООГҮЙ. Кодыг Vercel-д байршуулж амжилттай Deploy хийх болон Cloudflare DNS-ийг тохируулах үлдсэн.

1. САЙТЫГ VERCEL-Д БАЙРШУУЛАХ
-----------------------------
Энэ хавтсыг компьютер дээр задлаад Terminal / Command Prompt нээнэ.

1) Node.js суулгасан эсэхээ шалгана: node -v
2) Vercel CLI суулгана:
   npm install -g vercel
3) Vercel-д нэвтэрнэ:
   vercel login
4) Энэ хавтас руу орно:
   cd hassuuri-volunteer-site
5) Одоо байгаа Vercel төсөлтэй холбоно:
   vercel link
   Team: ljargal459-1076-ийн төсөл
   Project: hassuuri-volunteer
6) Production байршуулалт хийнэ:
   vercel --prod

Framework: Other / None
Build Command: хоосон (эсвэл None)
Output Directory: .
Root Directory: .

Vercel CLI асуух үед одоо байгаа төслийг сонгоно. Deploy дууссаны дараа гарсан URL-аар сайт нээгдэж байгаа эсэхийг шалгана.

2. CLOUDFLARE DNS-Д ДОМЭЙН ХОЛБОХ
---------------------------------
Домэйн одоогоор Cloudflare nameserver ашиглаж байна:
- glen.ns.cloudflare.com
- candy.ns.cloudflare.com

Cloudflare -> DNS -> Records хэсэгт дараах бичлэгүүдийг нэмнэ:

A      Name: @      IPv4: 216.198.79.1
A      Name: @      IPv4: 64.29.17.1
CNAME  Name: www    Target: e77690358eb870e9.vercel-dns-017.com

Cloudflare proxy-г түр унтрааж (DNS only / саарал үүл) Vercel баталгаажуулсны дараа шаардлагатай бол дахин тохируулж болно. Өмнө нь ижил нэртэй A, AAAA эсвэл CNAME бичлэг байвал шууд устгалгүйгээр эхлээд аль үйлчилгээ ашиглаж байгааг шалгана.

Vercel -> Project -> Settings -> Domains хэсэгт khassuursivolunteer.site-ийн төлөв Valid / Configured болсон эсэхийг шалгана. DNS өөрчлөлт тархахад хугацаа орж болно. Vercel дээр санал болгож буй утгууд өөрчлөгдвөл тэнд харагдаж буй хамгийн сүүлийн зааврыг дагана.

3. ЭХНИЙ АДМИН ХЭРЭГЛЭГЧ ҮҮСГЭХ
--------------------------------
Сайт нийтлэгдсэний дараа Supabase Dashboard руу нэвтэрнэ.

1) Hassuuri Volunteer төсөл -> Authentication -> Users -> Add user.
2) Сайтын админ болох ажилтны и-мэйл болон хүчтэй нууц үгээр хэрэглэгч үүсгэнэ.
3) Тухайн хэрэглэгчийн UUID-г хуулна.
4) SQL Editor дээр дараах SQL-ийг ажиллуулж UUID-г солино:

   insert into public.admin_users (user_id)
   values ('AUTH_USER_UUID_HERE');

5) Сайт дээрх Админ товчоор тэр и-мэйл, нууц үгээр нэвтэрнэ.

Админ нууц үгийг чат, код эсвэл config.js-д бүү хадгал. Зөвхөн эрх бүхий ажилтанд өгнө.

4. ӨГӨГДЛИЙН САН, АЮУЛГҮЙ БАЙДАЛ
-------------------------------
Supabase project ref: rzooifrzbdqngxiftxiw
Project URL: https://rzooifrzbdqngxiftxiw.supabase.co
Region: Tokyo (ap-northeast-1)

config.js-д зөвхөн Project URL болон publishable key байна. Энэ түлхүүр нь веб хөтөчид ашиглах зориулалттай. service_role / secret key болон database password-ийг браузерын кодод хэзээ ч бүү оруул.

Үүссэн хүснэгтүүд:
- public.projects — сайн дурын ажил
- public.events — арга хэмжээ
- public.member_applications — гишүүнчлэлийн хүсэлт
- public.admin_users — админы эрх

RLS бүх хүснэгт дээр идэвхтэй. Нийтийн хэрэглэгч ажлууд, арга хэмжээг уншиж, зөвхөн гишүүнчлэлийн хүсэлт шинээр илгээх эрхтэй. Хүсэлтүүдийг зөвхөн админ харж, өөрчилнө. Зураг хадгалах volunteer-media bucket үүссэн.

5. ФАЙЛУУД
-----------
index.html       Нүүр хуудас, үндсэн хэсгүүд
styles.css       Загвар, өнгө, responsive дизайн
app.js           Supabase холболт, онлайн бүртгэл, админ удирдлага
config.js        Supabase Project URL болон publishable key
schema.sql       Өгөгдлийн сангийн хүснэгт, RLS хамгаалалт, Storage тохиргооны SQL
vercel.json      Vercel-ийн үндсэн тохиргоо
robots.txt       Хайлтын системийн тохиргоо
assets/logo.webp Таны өгсөн Volunteer Club лого

АНХААР: Энэ багцад нууц админ нууц үг болон service_role түлхүүр байхгүй.
