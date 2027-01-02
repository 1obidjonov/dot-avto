// Документы сайта: правила, данные людей, источники. Русский и узбекский тексты держим рядом и меняем вместе.
// Писали по ЗРУ-547 (персональные данные, в редакции ЗРУ-1125), ЗРУ-792 (электронная коммерция), ЗРУ-42 (авторское право). Перед запуском показать юристу.
// Что обещаем здесь, должно быть правдой в коде: меняется хранение данных — меняется и текст.
import type { Lang } from "./i18n";

/** Кто ведёт сайт: полное название, адрес, почта. Закон требует указать до запуска; пусто — страница честно пишет, что сайт тестовый. */
export const OPERATOR: { name: string; address: string; email: string } | null = null;
export const LEGAL_DATE = "2027-01-02";
export type DocId = "terms" | "privacy" | "sources";
export const DOCS: [DocId, string][] = [["terms", "Правила"], ["privacy", "Ваши данные"], ["sources", "Источники"]];
type Part = { h: string; p?: string[]; li?: string[] };
export type Doc = { title: string; lead: string; parts: Part[] };

const RU: Record<DocId, Doc> = {
  terms: {
    title: "Правила", lead: "Коротко: мы помогаем найти машину и понять её цену. Продаёт её не сайт, а человек из объявления.",
    parts: [
      { h: "Что такое dot.avto", p: ["Сайт собирает объявления о продаже машин из открытых источников и показывает объявления, поданные прямо у нас. Пользуясь сайтом, вы соглашаетесь с этими правилами. Не согласны — пожалуйста, не пользуйтесь сайтом.", "Мы не продаём эти машины, не владеем ими и не участвуем в сделке. Договор заключают покупатель и продавец."] },
      { h: "Данные в объявлениях", p: ["Год, пробег, цену и состояние машины указывает продавец. Мы их читаем автоматически и можем ошибиться. Перед покупкой осмотрите машину, проверьте документы и не отправляйте деньги заранее."] },
      { h: "Оценка цены", p: ["Обычную цену, пометку «ниже рынка» и ответ бота считает программа по объявлениям в продаже. Это подсказка, а не отчёт об оценке: для суда, банка или страховой он не подойдёт."] },
      { h: "Если вы подаёте объявление", li: ["Продавайте машину, которой можете распоряжаться, и пишите правду о ней.", "Загружайте свои фото или те, которыми вам разрешили пользоваться.", "Вы разрешаете нам бесплатно показывать объявление на сайте, в боте и в ссылках на него, пока оно опубликовано.", "Имя и телефон из объявления увидят все посетители.", "Объявление сначала проверяем. Можем отказать или снять его, если оно нарушает правила или закон; причину напишем.", "Изменить, скрыть или удалить объявление можно в разделе «Мои объявления»."] },
      { h: "Чего делать нельзя", li: ["Выгружать сайт или его базу программами и ботами, строить на ней другой сервис без нашего письменного разрешения. Обычный поиск Google и Яндекса разрешён.", "Использовать телефоны продавцов для рекламы и рассылок.", "Обходить защиту сайта и мешать его работе.", "Подавать ложные объявления и отмечать проданными чужие машины, которые продаются."] },
      { h: "Машины из Китая", p: ["Цена и платежи при ввозе — предварительный расчёт. Точную сумму и условия закрепляет договор, заявка на сайте ни к чему не обязывает."] },
      { h: "Ответственность", p: ["Мы стараемся, чтобы сайт работал без перерывов и ошибок, но не можем этого обещать. За поступки продавцов и покупателей и за содержание их объявлений отвечают они сами. Если закон возлагает ответственность на нас, эти правила её не отменяют."] },
      { h: "Изменения и споры", p: ["О важных изменениях напишем на этой странице за 30 дней. Споры стараемся решить перепиской, если не вышло — по законам Республики Узбекистан."] },
    ],
  },
  privacy: {
    title: "Ваши данные", lead: "Коротко: храним только то, без чего сайт не работает, никому не продаём и удаляем по вашей просьбе.",
    parts: [
      { h: "Что храним", li: [
        "Аккаунт: почта из dot ID, а также имя, ник и фото, если вы их добавили. Ваше избранное, поиски и недавно просмотренные машины. Если включили уведомления, dot ID хранит и ваш Telegram.",
        "Ваше объявление: данные машины, фото, текст, имя, телефон и Telegram, если указали.",
        "Заявка на машину из Китая: имя, телефон, как с вами связаться, и вопрос.",
        "Просьба убрать объявление: что вы написали и контакт для ответа.",
        "Отметка «уже продана»: вместо вашего адреса в сети храним код, по которому человека не узнать."] },
      { h: "Проверка объявлений в боте", p: ["Пост или скриншот прочитаем, ответим и не сохраним. Остаётся только счёт: что проверили и какой была модель. Вместо вашего Telegram — код."] },
      { h: "Объявления из открытых каналов", p: ["Телефон продавца в своей базе не храним. В тексте объявления он закрыт, а для поиска повторов и других машин того же продавца вместо номера лежит код. Когда вы открываете машину, сайт берёт имя и телефон из исходного поста; эта копия держится на сервере около суток.", "Когда объявление снимают, на сайте остаётся только история машины: цена, пробег и дата."] },
      { h: "Чего у нас нет", p: ["Паспортных данных, отпечатков, геолокации. Рекламных счётчиков и слежки за вами на других сайтах тоже нет."] },
      { h: "Посещения", p: ["Считаем без имён: сколько устройств зашло за день, какие разделы и машины открывали и сколько раз нажали «Позвонить». К нам приходит только «плюс один»: кто это был, не записываем."] },
      { h: "Что лежит на вашем устройстве", p: ["Язык, тема, избранное, поиски и черновик объявления хранятся в памяти браузера, а ещё отметка, что сегодня вас уже посчитали. Если вы вошли, там же ключ входа."] },
      { h: "Зачем это нужно", p: ["Чтобы показать ваше объявление, вернуть избранное на другом устройстве, ответить на заявку и прислать уведомления, которые вы сами включили. Для другого ваши данные не используем."] },
      { h: "Где хранятся и кто их видит", p: ["Серверы стоят за пределами Узбекистана, их даёт компания Vercel, базу данных — Neon. Отправляя объявление или заявку, вы соглашаетесь на передачу и хранение данных там. Данные видят сотрудники dot.avto, которым они нужны для ответа. Остальным передаём, только если этого требует закон."] },
      { h: "Сколько храним", li: ["Аккаунт и объявления — пока вы их не удалите.", "Заявку — пока она нужна, чтобы ответить вам, или до вашей просьбы удалить.", "Загруженные фото без объявления — до двух суток."] },
      { h: "Ваши права", p: ["Вы можете узнать, что у нас есть о вас, исправить, удалить или забрать согласие назад. Удалить аккаунт со всеми данными можно в профиле. Обо всём остальном напишите через форму «Убрать объявление»: отвечаем за три рабочих дня."] },
    ],
  },
  sources: {
    title: "Источники", lead: "Коротко: откуда берутся машины на сайте и как убрать своё объявление.",
    parts: [
      { h: "Откуда объявления", li: ["Открытые Telegram-каналы и группы о продаже машин.", "Сайты OLX и A-bozor: оттуда только сведения о машине и ссылка на объявление. Фото, описание, имя и телефон продавца мы с них не берём.", "Объявления, которые продавцы подали прямо на dot.avto.", "Раздел «Из Китая» — каталог партнёра, с его разрешения."] },
      { h: "Как показываем", p: ["Одну машину из разных каналов собираем в одну карточку и у каждой ставим ссылку на исходное объявление. Если фото осталось на другом сайте, вместо него стоит размытый рисунок: это не снимок самой машины. Сравнение с рынком, история цены и одинаковые объявления — наша работа."] },
      { h: "Если это ваше объявление", p: ["Продали машину, не хотите быть на сайте или нашли ошибку — попросите убрать. Ответим за три рабочих дня. Убранная машина не вернётся, даже если канал выложит её снова."] },
      { h: "Если это ваши фото или видео", p: ["Права на них остаются у вас. Напишите, где они у нас показаны, и мы их уберём."] },
      { h: "Если это ваш канал или сайт", p: ["Напишите нам, если хотите убрать его из поиска, добавить или договориться о другом порядке работы."] },
      { h: "Торговые знаки", p: ["Названия марок и моделей принадлежат их владельцам. Мы называем их только затем, чтобы было понятно, какая машина продаётся."] },
    ],
  },
};
const UZ: Record<DocId, Doc> = {
  terms: {
    title: "Qoidalar", lead: "Qisqasi: biz maşina topişga va uning narxini tuşunişga yordam beramiz. Maşinani sayt emas, e’londagi odam sotadi.",
    parts: [
      { h: "dot.avto nima", p: ["Sayt oçiq manbalardagi maşina e’lonlarini yiğadi va bevosita bizga berilgan e’lonlarni körsatadi. Saytdan foydalanib, şu qoidalarga rozi bölasiz. Rozi bölmasangiz, iltimos, saytdan foydalanmang.", "Biz bu maşinalarni sotmaymiz, ularning egasi emasmiz va bitimda qatnaşmaymiz. Şartnomani xaridor va sotuvçi tuzadi."] },
      { h: "E’londagi ma’lumotlar", p: ["Maşinaning yili, yurgani, narxi va holatini sotuvçi yozadi. Biz ularni avtomatik öqiymiz va xato qilişimiz mumkin. Sotib olişdan oldin maşinani köring, hujjatlarini tekşiring va pulni oldindan yubormang."] },
      { h: "Narxni baholaş", p: ["Odatdagi narx, «bozordan arzon» belgisi va bot javobini dastur sotuvdagi e’lonlar böyiça hisoblaydi. Bu maslahat, baholaş hisoboti emas: sud, bank yoki suğurta uçun yaramaydi."] },
      { h: "E’lon bersangiz", li: ["Özingiz tasarruf qila oladigan maşinani soting va u haqda rostini yozing.", "Öz suratlaringizni yoki foydalanişga ruxsat berilganlarini yuklang.", "E’lon çop etilgan paytda uni saytda, botda va havolalarda bepul körsatişimizga ruxsat berasiz.", "E’londagi ism va telefonni hamma köradi.", "E’lonni avval tekşiramiz. Qoida yoki qonunga zid bölsa, rad etişimiz yoki olib taşlaşimiz mumkin; sababini yozamiz.", "E’lonni «E’lonlarim» bölimida özgartiriş, yaşiriş yoki öçiriş mumkin."] },
      { h: "Nima qiliş mumkin emas", li: ["Saytni yoki uning bazasini dastur va botlar bilan köçiriş, yozma ruxsatimizsiz uning asosida boşqa xizmat quriş. Google va Yandexning oddiy qidiruviga ruxsat bor.", "Sotuvçilar telefonidan reklama va xabar tarqatiş uçun foydalaniş.", "Sayt himoyasini çetlab ötiş va uning işiga xalaqit beriş.", "Yolğon e’lon beriş va sotuvdagi maşinani sotilgan deb belgilaş."] },
      { h: "Xitoydan maşinalar", p: ["Narx va olib kiriş tölovlari — dastlabki hisob. Aniq summa va şartlar şartnomada belgilanadi, saytdagi ariza heç narsaga majbur qilmaydi."] },
      { h: "Javobgarlik", p: ["Sayt uzilişsiz va xatosiz işlaşiga harakat qilamiz, lekin bunga va’da bera olmaymiz. Sotuvçi va xaridorlarning işlari hamda e’lonlari mazmuni uçun ularning özi javob beradi. Qonun javobgarlikni bizga yuklasa, bu qoidalar uni bekor qilmaydi."] },
      { h: "Özgarişlar va nizolar", p: ["Muhim özgarişlar haqida şu sahifada 30 kun oldin yozamiz. Nizolarni yozişma orqali hal qilişga harakat qilamiz, bölmasa — Özbekiston Respublikasi qonunlari böyiça."] },
    ],
  },
  privacy: {
    title: "Ma’lumotlaringiz", lead: "Qisqasi: sayt işlaşi uçun zarur narsanigina saqlaymiz, heç kimga sotmaymiz va iltimosingiz bilan öçiramiz.",
    parts: [
      { h: "Nimani saqlaymiz", li: [
        "Akkaunt: dot ID’dagi poçta, şuningdek ism, nik va surat, agar qöşgan bölsangiz. Sevimlilar, qidiruvlar va yaqinda körilgan maşinalar. Bildirişnomalarni yoqsangiz, dot ID Telegramingizni ham saqlaydi.",
        "E’loningiz: maşina ma’lumotlari, suratlar, matn, ism, telefon va Telegram, agar körsatgan bölsangiz.",
        "Xitoydan maşina uçun ariza: ism, telefon, boğlaniş usuli va savol.",
        "E’lonni olib taşlaş iltimosi: yozganingiz va javob uçun kontakt.",
        "«Sotilgan» belgisi: tarmoqdagi manzilingiz örniga odamni aniqlab bölmaydigan kod saqlaymiz."] },
      { h: "Botda e’lon tekşiriş", p: ["Post yoki skrinşotni öqiymiz, javob beramiz va saqlamaymiz. Faqat hisob qoladi: nima tekşirildi va qaysi model edi. Telegramingiz örnida — kod."] },
      { h: "Oçiq kanallardagi e’lonlar", p: ["Sotuvçi telefonini öz bazamizda saqlamaymiz. E’lon matnida u yopilgan, takrorlar va şu sotuvçining boşqa maşinalarini topiş uçun raqam örnida kod turadi. Maşinani oçganingizda sayt ism va telefonni asl postdan oladi; bu nusxa serverda bir sutkaça turadi.", "E’lon olib taşlanganda saytda faqat maşina tarixi qoladi: narxi, yurgani va sanasi."] },
      { h: "Bizda nima yöq", p: ["Pasport ma’lumotlari, barmoq izlari, geolokatsiya. Reklama hisoblagiçlari va boşqa saytlarda sizni kuzatiş ham yöq."] },
      { h: "Taşriflar", p: ["Ismsiz sanaymiz: bir kunda nechta qurilma kirgani, qaysi bölim va maşinalar ochilgani va «Qönğiroq» necha marta bosilgani. Bizga faqat «yana bitta» degan belgi keladi: kim ekanini yozmaymiz."] },
      { h: "Qurilmangizda nima turadi", p: ["Til, mavzu, sevimlilar, qidiruvlar va e’lon qoralamasi, şuningdek bugun sanalganingiz haqidagi belgi brauzer xotirasida saqlanadi. Kirgan bölsangiz, kiriş kaliti ham şu yerda."] },
      { h: "Bu nima uçun kerak", p: ["E’loningizni körsatiş, boşqa qurilmada sevimlilarni qaytariş, arizaga javob beriş va özingiz yoqqan bildirişnomalarni yuboriş uçun. Boşqa maqsadda foydalanmaymiz."] },
      { h: "Qayerda saqlanadi va kim köradi", p: ["Serverlar Özbekistondan taşqarida, ularni Vercel, ma’lumotlar bazasini Neon kompaniyasi beradi. E’lon yoki ariza yuborib, ma’lumotlar u yerga uzatilişi va saqlanişiga rozi bölasiz. Ma’lumotlarni javob beriş uçun kerak bölgan dot.avto xodimlari köradi. Boşqalarga faqat qonun talab qilsa beramiz."] },
      { h: "Qança saqlaymiz", li: ["Akkaunt va e’lonlar — özingiz öçirmaguningizça.", "Ariza — sizga javob beriş uçun kerak bölguniça yoki öçirişni söraguningizga qadar.", "E’lonsiz yuklangan suratlar — ikki sutkagaça."] },
      { h: "Huquqlaringiz", p: ["Siz haqingizda nima borligini biliş, tuzatiş, öçiriş yoki rozilikni qaytarib oliş mumkin. Akkauntni barça ma’lumotlari bilan profilda öçirasiz. Qolgan hammasi haqida «E’lonni olib taşlaş» şakli orqali yozing: uç iş kunida javob beramiz."] },
    ],
  },
  sources: {
    title: "Manbalar", lead: "Qisqasi: saytdagi maşinalar qayerdan olinadi va öz e’loningizni qanday olib taşlaş mumkin.",
    parts: [
      { h: "E’lonlar qayerdan", li: ["Maşina sotiş haqidagi oçiq Telegram kanallari va guruhlari.", "OLX va A-bozor saytlari: u yerdan faqat maşina haqidagi ma’lumot va e’longa havola. Surat, tavsif, sotuvçi ismi va telefonini olmaymiz.", "Sotuvçilar bevosita dot.avto’ga bergan e’lonlar.", "«Xitoydan» bölimi — hamkor katalogi, uning ruxsati bilan."] },
      { h: "Qanday körsatamiz", p: ["Turli kanallardagi bitta maşinani bitta kartoçkaga yiğamiz va har birida asl e’longa havola qöyamiz. Surat boşqa saytda qolgan bölsa, örnida xira rasm turadi: bu maşinaning öz surati emas. Bozor bilan taqqoslaş, narx tarixi va bir xil e’lonlarni topiş — bizning işimiz."] },
      { h: "Agar bu sizning e’loningiz bölsa", p: ["Maşinani sotgan bölsangiz, saytda turişini istamasangiz yoki xato topsangiz — olib taşlaşni sorang. Uç iş kunida javob beramiz. Olib taşlangan maşina kanal uni qayta çiqarsa ham qaytmaydi."] },
      { h: "Agar bu sizning surat yoki videongiz bölsa", p: ["Ularga huquq sizda qoladi. Bizda qayerda körsatilganini yozing, olib taşlaymiz."] },
      { h: "Agar bu sizning kanalingiz yoki saytingiz bölsa", p: ["Uni qidiruvdan olib taşlaş, qöşiş yoki boşqaça işlaş haqida kelişişni istasangiz, bizga yozing."] },
      { h: "Savdo belgilari", p: ["Marka va model nomlari ularning egalariga tegişli. Qaysi maşina sotilayotgani tuşunarli bölişi uçungina ularni yozamiz."] },
    ],
  },
};
export const docOf = (id: DocId, l: Lang): Doc => (l === "uz" ? UZ : RU)[id];
