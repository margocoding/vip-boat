import type { Language } from "@/data/locale";

// Shared component and page UI copy. Read it through t(language).ui in application code.
export const uiMessages = {
  mediaCarousel: {
    ru: { previous: "Предыдущий кадр", next: "Следующий кадр", pause: "Остановить перелистывание", play: "Возобновить перелистывание", videoPlay: "Включить видео", videoPause: "Приостановить видео", loading: "Загрузка…", error: "Не удалось загрузить фото.", retry: "Повторить" },
    en: { previous: "Previous slide", next: "Next slide", pause: "Pause slideshow", play: "Resume slideshow", videoPlay: "Play video", videoPause: "Pause video", loading: "Loading…", error: "Could not load the photo.", retry: "Retry" },
    zh: { previous: "上一张", next: "下一张", pause: "暂停轮播", play: "继续轮播", videoPlay: "播放视频", videoPause: "暂停视频", loading: "正在加载…", error: "照片加载失败。", retry: "重试" },
  },
  inlineVideo: {
    ru: { pause: "Пауза", play: "Воспроизвести", seek: "Перемотка", mute: "Выключить звук", unmute: "Включить звук", settings: "Настройки видео", speed: "Скорость", expand: "На весь экран", open: "Открыть видео отдельно" },
    en: { pause: "Pause", play: "Play", seek: "Seek", mute: "Mute", unmute: "Unmute", settings: "Video settings", speed: "Playback speed", expand: "Full screen", open: "Open video separately" },
    zh: { pause: "暂停", play: "播放", seek: "播放进度", mute: "静音", unmute: "取消静音", settings: "视频设置", speed: "播放速度", expand: "全屏", open: "单独打开视频" },
  },
  externalMedia: {
    ru: { play: "Смотреть видео", loading: "Загрузка видео…", unavailable: "Не удалось загрузить видео.", retry: "Повторить" },
    en: { play: "Play video", loading: "Loading video…", unavailable: "The video could not load.", retry: "Retry" },
    zh: { play: "播放视频", loading: "正在加载视频…", unavailable: "无法加载视频。", retry: "重试" },
  },
  boatDetail: {
    ru: { exterior: "Внешний вид", interior: "Интерьер", video: "Видеообзор", rate: "от", hour: "час", metre: "м", guests: "гостей", about: "На борту", similar: "Другие суда", pdf: "Скачать PDF", specs: ["Фуршет", "Банкет", "Столы", "Стулья"] },
    en: { exterior: "Exterior", interior: "Interior", video: "Video tour", rate: "from", hour: "hour", metre: "m", guests: "guests", about: "On board", similar: "Other vessels", pdf: "Download PDF", specs: ["Reception", "Banquet", "Tables", "Chairs"] },
    zh: { exterior: "外观", interior: "内部", video: "视频导览", rate: "起价", hour: "小时", metre: "米", guests: "位客人", about: "船上设施", similar: "其他船只", pdf: "下载 PDF", specs: ["酒会", "宴会", "桌", "椅"] },
  },
  boatCard: {
    ru: { from: "от", hour: "час", metre: "м", guests: "гостей", buffet: "Фуршет", banquet: "Банкет", tables: "Столов", chairs: "Стульев", media: "Галерея" },
    en: { from: "from", hour: "hour", metre: "m", guests: "guests", buffet: "Reception", banquet: "Banquet", tables: "Tables", chairs: "Chairs", media: "Gallery" },
    zh: { from: "起价", hour: "小时", metre: "米", guests: "位客人", buffet: "酒会", banquet: "宴会", tables: "桌", chairs: "椅", media: "图片" },
  },
  boatCardMedia: {
    ru: { photo: "Фото", photos: "Фотографии", all: "Открыть все фотографии", video: "Видео", play: "Смотреть видео", interior: "Интерьер", onBoard: "На борту" },
    en: { photo: "Photo", photos: "Photos", all: "Open all photos", video: "Video", play: "Play video", interior: "Interior", onBoard: "On board" },
    zh: { photo: "照片", photos: "照片", all: "查看全部照片", video: "视频", play: "播放视频", interior: "内部", onBoard: "船上" },
  },
  virtualTour: {
    ru: { open: "3D-тур", caption: "Виртуальный тур", external: "Открыть в новой вкладке", desktop: "Скачать для Windows", desktopArchive: "Скачать архив для компьютера" },
    en: { open: "3D tour", caption: "Virtual tour", external: "Open in a new tab", desktop: "Download for Windows", desktopArchive: "Download desktop archive" },
    zh: { open: "3D 导览", caption: "虚拟导览", external: "在新标签页打开", desktop: "下载 Windows 版本", desktopArchive: "下载电脑端压缩包" },
  },
  visitorChat: {
    ru: { open: "Чат", title: "Чат Rentmarine", intro: "Поможем подобрать судно, маршрут и услуги для вашей прогулки.", consent: "Я согласен на обработку данных и ознакомился с политикой конфиденциальности.", privacy: "Политика", data: "Согласие", text: "Сообщение", placeholder: "Напишите ваш вопрос", send: "Отправить", sending: "Отправляем…", connecting: "Подключаем чат…", error: "Не удалось связаться с чатом. Попробуйте ещё раз.", retry: "Повторить", waiting: "Ожидание ответа", status: { new: "Подбор аренды", manager: "Ответит менеджер" }, role: { visitor: "Вы", manager: "Менеджер" } },
    en: { open: "Chat", title: "Rentmarine chat", intro: "We can help you choose a vessel, route and extras for your charter.", consent: "I consent to data processing and have read the privacy policy.", privacy: "Privacy policy", data: "Consent", text: "Message", placeholder: "Write your question", send: "Send", sending: "Sending…", connecting: "Connecting…", error: "Chat is unavailable. Please try again.", retry: "Retry", waiting: "Waiting for a reply", status: { new: "Charter enquiries", manager: "A manager will reply" }, role: { visitor: "You", manager: "Manager" } },
    zh: { open: "咨询", title: "Rentmarine 在线咨询", intro: "我们可以帮您选择船只、路线和租船服务。", consent: "我同意处理个人数据并已阅读隐私政策。", privacy: "隐私政策", data: "数据同意", text: "消息", placeholder: "请输入您的问题", send: "发送", sending: "发送中…", connecting: "正在连接…", error: "暂时无法连接，请重试。", retry: "重试", waiting: "等待回复", status: { new: "租船咨询", manager: "工作人员将回复" }, role: { visitor: "您", manager: "工作人员" } },
  },
  cookieConsent: {
    ru: { title: "Cookie и аналитика", text: "Используем необходимые cookie для работы сайта. Google Analytics — только с вашего отдельного согласия. Можно отказаться от аналитики и продолжить пользоваться сайтом.", necessary: "Только необходимые", save: "Сохранить выбор", saved: "Выбор сохранён.", policy: "О cookie", privacy: "Политика обработки данных", analytics: "Я согласен на обработку данных в Google Analytics и их трансграничную передачу Google LLC в США на условиях отдельного согласия.", analyticsDocument: "Прочитать согласие" },
    en: { title: "Cookies and analytics", text: "We use necessary cookies to run the site. Google Analytics requires your separate consent. You can decline analytics and continue using the site.", necessary: "Necessary only", save: "Save choice", saved: "Your choice has been saved.", policy: "Cookie policy", privacy: "Privacy policy", analytics: "I consent to data processing by Google Analytics and cross-border transfer to Google LLC in the USA under the separate consent terms.", analyticsDocument: "Read the consent (Russian)" },
    zh: { title: "Cookie 与分析", text: "网站使用必要的 Cookie。Google Analytics 需要您的单独同意。拒绝分析不会影响使用网站。", necessary: "仅必要项", save: "保存选择", saved: "已保存您的选择。", policy: "Cookie 政策", privacy: "隐私政策", analytics: "我同意按照单独同意书的条款，通过 Google Analytics 处理数据并将数据跨境传输至美国的 Google LLC。", analyticsDocument: "阅读同意书（俄语）" },
  },
  enquiryQuote: {
    ru: { stale: "Условия аренды изменились. Обновите страницу и проверьте новую смету.", title: "Смета аренды", trip: "Рейс", guests: "Гостей", options: "Услуги", total: "Предварительно", optional: "необязательно", locale: "ru-RU" },
    en: { stale: "The charter terms have changed. Reload the page and review the updated estimate.", title: "Charter estimate", trip: "Trip", guests: "Guests", options: "Services", total: "Estimated total", optional: "optional", locale: "en-GB" },
    zh: { stale: "租赁条件已更新。请刷新页面并确认最新报价。", title: "租船估算", trip: "航程", guests: "人数", options: "服务", total: "预估总价", optional: "选填", locale: "zh-CN" },
  },
  cateringPartners: {
    ru: { title: "Кейтеринг от партнёров", ask: "Подобрать меню", description: "Подберём меню и формат подачи под ваше мероприятие на воде.", details: "Посмотреть меню", photos: "Фото и видео", menus: { banquet: "Банкетное меню", reception: "Фуршетное меню", lunch: "Меню обедов" } },
    en: { title: "Catering partners", ask: "Discuss your menu", description: "We help you pick a menu and service style for your event on the water.", details: "View menus", photos: "Photos and video", menus: { banquet: "Banquet menu", reception: "Reception menu", lunch: "Lunch menu" } },
    zh: { title: "餐饮合作伙伴", ask: "咨询菜单", description: "我们将为您的水上活动提供菜单及餐饮服务建议。", details: "查看菜单", photos: "图片与视频", menus: { banquet: "宴会菜单", reception: "酒会菜单", lunch: "午餐菜单" } },
  },
  cruiseDetail: {
    ru: { photos: "Фотографии круиза", places: "Посещаемые места", gallery: "На борту", tour: "Тур по каюте", cabin: "Описание каюты", story: "О круизе", included: "Что входит", pier: "Причал отправления", video: "Видеообзор круиза", map: "Схема маршрута", plan: "Планировка судна", plans: "Маршрут и судно", enquire: "Обсудить круиз" },
    en: { photos: "Cruise photos", places: "Places to visit", gallery: "On board", tour: "Cabin tour", cabin: "Cabin accommodation", story: "About the cruise", included: "What's included", pier: "Departure pier", video: "Cruise video", map: "Route map", plan: "Deck plan", plans: "Route and deck plans", enquire: "Enquire about this cruise" },
    zh: { photos: "游轮照片", places: "沿途景点", gallery: "船上设施", tour: "客舱导览", cabin: "客舱介绍", story: "行程介绍", included: "包含项目", pier: "出发码头", video: "游轮视频", map: "线路图", plan: "甲板平面图", plans: "航线与船舶平面图", enquire: "咨询游轮行程" },
  },
  cruiseVideoCredit: {
    ru: "В кадре — прогулка на теплоходе «Политрук Бочаров».",
    en: "Filmed aboard the motor ship Politruk Bocharov.",
    zh: "拍摄于博恰罗夫号游船。",
  },
  editorialPage: {
    ru: { details: "Подробнее", menu: "Скачать меню", choose: "Подобрать судно", format: "Обсудить формат" },
    en: { details: "View details", menu: "Download menu (in Russian)", choose: "Explore the fleet", format: "Discuss the event" },
    zh: { details: "查看详情", menu: "下载菜单（俄语）", choose: "选择船只", format: "咨询活动安排" },
  },
  estimateDrawer: { ru: "Калькулятор аренды", en: "Charter calculator", zh: "租船费用计算器" },
  favorites: {
    ru: { save: "В избранное", saved: "В избранном", empty: "Здесь появятся суда, которые вы добавите из карточек.", fleet: "К каталогу" },
    en: { save: "Save vessel", saved: "Saved", empty: "Vessels you save appear here.", fleet: "Explore the fleet" },
    zh: { save: "收藏", saved: "已收藏", empty: "收藏的船只将显示在这里。", fleet: "查看船只目录" },
  },
  fleetCatalog: {
    ru: { guests: "Сколько гостей?", guestHint: "Любое число", deck: "Палубы", sort: "Сортировка", any: "Все", oneDeck: "Однопалубные", twoDecks: "Двухпалубные", premium: "Премиум", recommended: "Рекомендуемые", lower: "Сначала дешевле", higher: "Сначала дороже", apply: "Показать суда", reset: "Сбросить", more: "Ещё фильтры", results: "Найдено судов", empty: "Подходящих судов нет", retry: "Измените параметры или сбросьте фильтры.", layout: "Число мест зависит от формата. Рассадку для вашей группы уточнит менеджер.", size: "Судов на странице", columns: "Карточек в ряду", type: "Тип судна", pager: "Страницы каталога", pick: "Подобрать парусную яхту", page: (number: number) => `Страница ${number}` },
    en: { guests: "Guests in your group", guestHint: "Any number", deck: "Decks", sort: "Sort by", any: "Any", oneDeck: "Single deck", twoDecks: "Two decks", premium: "Premium", recommended: "Recommended", lower: "Lowest price first", higher: "Highest price first", apply: "Show vessels", reset: "Reset", more: "More filters", results: "Matching vessels", empty: "No vessels match", retry: "Change the filters or clear your selection.", layout: "Capacity depends on the event format. Our team can confirm seating for your group.", size: "Vessels per page", columns: "Cards per row", type: "Vessel type", pager: "Catalog pages", pick: "Find a sailing yacht", page: (number: number) => `Page ${number}` },
    zh: { guests: "同行宾客人数", guestHint: "不限人数", deck: "甲板", sort: "排序", any: "不限", oneDeck: "单层甲板", twoDecks: "双层甲板", premium: "高端", recommended: "推荐", lower: "价格从低到高", higher: "价格从高到低", apply: "查看船只", reset: "重置", more: "更多筛选", results: "匹配的船只", empty: "暂无符合条件的船只", retry: "请调整或清除筛选条件。", layout: "可容纳人数取决于活动形式。工作人员可为您确认座位安排。", size: "每页船只", columns: "每行卡片", type: "船只类型", pager: "目录页码", pick: "咨询帆船", page: (number: number) => `第 ${number} 页` },
  },
  pierMap: {
    ru: { title: "Базовый причал", show: "Показать на Яндекс Картах", unknown: "Место посадки уточнит менеджер.", film: "Видеообзор причала", club: "В кадре — Речной яхт-клуб на Петровской косе", source: "Телеканал «Санкт-Петербург»" },
    en: { title: "Home pier", show: "Show on Yandex Maps", unknown: "The charter team will confirm the boarding location.", film: "Marina video tour", club: "Filmed at the Petrovskaya Kosa River Yacht Club", source: "Saint Petersburg TV" },
    zh: { title: "始发码头", show: "在地图上查看", unknown: "工作人员将确认登船地点。", film: "码头视频导览", club: "拍摄地点为彼得罗夫沙嘴河上游艇俱乐部", source: "圣彼得堡电视台" },
  },
  programTerms: {
    ru: { from: "От", capacity: "Максимум гостей" }, en: { from: "From", capacity: "Maximum guests" }, zh: { from: "起价", capacity: "最多人数" },
  },
  relatedVessels: { ru: ["Предыдущие суда", "Следующие суда"], en: ["Previous vessels", "Next vessels"], zh: ["上一组船只", "下一组船只"] },
  rentalEstimate: {
    ru: { title: "Рассчитайте аренду", trip: "Ваш рейс", date: "Дата", start: "Начало", hours: "Часов", guests: "Гостей", food: "Кейтеринг", extras: "Дополнительные услуги", choices: { none: "Без кейтеринга", buffet: "Фуршет", banquet: "Банкет" }, units: { booking: "за аренду", hour: "за час", guest: "за гостя" }, perGuest: "с человека", result: "Ваш расчёт", hire: "Аренда", technicalTime: (hours: number, percent: number) => `Техническое время · ${String(hours).replace(".", ",")} ч × ${percent}% средней ставки рейса`, calendarTitle: "Выберите дату", previousMonth: "Предыдущий месяц", nextMonth: "Следующий месяц", hour: "ч", price: "Предварительная стоимость", ready: "Продолжить к заявке", chooseDate: "Выберите дату для расчёта.", notice: "Техническое время добавляется в смету только при выборе в дополнительных услугах. Окончательную стоимость менеджер подтвердит при бронировании.", total: "Предварительно", breakdown: "Детали", minimum: "Минимум", servings: "мест", editGuests: "Изменить число гостей", tooMany: (format: string, count: number) => `${format} на этом судне — до ${count} гостей. Уменьшите число гостей или выберите другой формат.`, high: "повышенный тариф", special: (label: string, price: boolean) => `${label}: ${price ? "особая цена" : "повышенный тариф"}`, peak: "Высокий сезон", season: "Сезон", weekend: "Пятница — воскресенье: повышенный тариф", band: (from: string, to: string) => `С ${from} до ${to} — повышенный тариф`, minimumHours: (hours: number) => `В это время аренда от ${hours} ч` },
    en: { title: "Estimate your charter", trip: "Your trip", date: "Date", start: "Departure", hours: "Hours", guests: "Guests", food: "Catering", extras: "Extras", choices: { none: "No catering", buffet: "Reception", banquet: "Banquet" }, units: { booking: "per charter", hour: "per hour", guest: "per guest" }, perGuest: "per guest", result: "Your estimate", hire: "Charter", technicalTime: (hours: number, percent: number) => `Technical time · ${hours} hr × ${percent}% of the trip's average hourly rate`, calendarTitle: "Choose a date", previousMonth: "Previous month", nextMonth: "Next month", hour: "hr", price: "Estimated total", ready: "Continue to enquiry", chooseDate: "Choose a date to see the estimate.", notice: "Technical time is added only when you select it under extras. Our team will confirm the final price when you book.", total: "Estimate", breakdown: "Breakdown", minimum: "Minimum", servings: "places", editGuests: "Change guest count", tooMany: (format: string, count: number) => `${format} seats up to ${count} guests on this vessel. Reduce your guest count or choose another format.`, high: "higher rate", special: (label: string, price: boolean) => `${label}: ${price ? "special price" : "higher rate"}`, peak: "High season", season: "Season", weekend: "Friday to Sunday: higher rate", band: (from: string, to: string) => `${from}–${to}: higher rate`, minimumHours: (hours: number) => `Minimum charter at this time: ${hours} hr` },
    zh: { title: "估算租船费用", trip: "您的航程", date: "日期", start: "出发时间", hours: "小时", guests: "人数", food: "餐饮", extras: "附加服务", choices: { none: "无需餐饮", buffet: "酒会", banquet: "宴会" }, units: { booking: "每次租赁", hour: "每小时", guest: "每位" }, perGuest: "每位", result: "费用估算", hire: "船只租赁", technicalTime: (hours: number, percent: number) => `技术时间 · ${hours} 小时 × 行程平均时租的 ${percent}%`, calendarTitle: "选择日期", previousMonth: "上个月", nextMonth: "下个月", hour: "小时", price: "预估总价", ready: "继续咨询", chooseDate: "请选择日期以查看预估费用。", notice: "仅当您在附加服务中选择技术时间时，才会将其计入预估费用。预订时，工作人员会确认最终价格。", total: "预估价格", breakdown: "查看明细", minimum: "最低消费", servings: "个座位", editGuests: "修改宾客人数", tooMany: (format: string, count: number) => `这艘船的${format}最多可接待 ${count} 位宾客。请减少人数或选择其他餐饮形式。`, high: "高峰价", special: (label: string, price: boolean) => `${label}：${price ? "特殊价格" : "高峰价"}`, peak: "旺季", season: "航季", weekend: "周五至周日：高峰价", band: (from: string, to: string) => `${from}–${to}：高峰价`, minimumHours: (hours: number) => `该时段最少租用 ${hours} 小时` },
  },
  routeMedia: {
    ru: { video: "Видеообзор маршрута", map: "Схема маршрута", photo: "Фотография", open: "Открыть в полном размере" },
    en: { video: "Route video", map: "Route map", photo: "Photo", open: "Open full size" },
    zh: { video: "航线视频", map: "线路图", photo: "照片", open: "查看原图" },
  },
  vesselGallery: {
    ru: { title: "Фотографии судна", action: "Открыть галерею", photo: "фото", all: "Все фото", exterior: "Внешний вид", interior: "Интерьер" },
    en: { title: "Vessel photos", action: "Open gallery", photo: "photos", all: "All photos", exterior: "Exterior", interior: "Interior" },
    zh: { title: "船只照片", action: "打开相册", photo: "张照片", all: "全部照片", exterior: "外观", interior: "内部" },
  },
  vesselFacts: {
    ru: ["Характеристики", "Удобства на борту"], en: ["Specifications", "Amenities on board"], zh: ["船只参数", "船上设施"],
  },
  vesselPreview: {
    ru: { play: "Включить видео", pause: "Поставить видео на паузу" }, en: { play: "Play preview", pause: "Pause preview" }, zh: { play: "播放预览", pause: "暂停预览" },
  },
  vesselPlans: {
    ru: { title: "Планировка судна", open: "Открыть схему в полном размере", credit: "На схеме — яхта CHARISMA II" },
    en: { title: "Deck plans", open: "Open full-size plan", credit: "Deck plan of CHARISMA II" },
    zh: { title: "甲板平面图", open: "查看完整图纸", credit: "CHARISMA II 游艇甲板平面图" },
  },
  catalogDetails: {
    ru: { body: "Подробное описание", specifications: "Характеристики", faq: "Вопросы и ответы", materials: "Меню и дополнительные материалы", reviews: "Отзывы гостей", outOfFive: "из 5" },
    en: { body: "Full description", specifications: "Specifications", faq: "Questions and answers", materials: "Menus and additional materials", reviews: "Guest reviews", outOfFive: "out of 5" },
    zh: { body: "详细介绍", specifications: "参数", faq: "常见问题", materials: "菜单及其他资料", reviews: "宾客评价", outOfFive: "满分 5 分" },
  },
  catalogRating: { ru: "Оценка в каталоге", en: "Fleet rating", zh: "船只评分" },
  descriptionDisclosure: { ru: ["Показать больше", "Скрыть"], en: ["Show more", "Show less"], zh: ["展开", "收起"] },
  singleLanguagePage: {
    ru: { documentNote: "Здесь приведена краткая информация.", requestDocument: "Запросить полный текст документа", noPosts: "Публикаций пока нет.", photosTitle: "Фотографии на воде", photosText: "Согласуйте время, маршрут и подходящее судно. В калькуляторе аренды можно добавить фотографа.", chooseYacht: "Выбрать яхту" },
    en: { documentNote: "This page provides a brief summary.", requestDocument: "Request the full document", noPosts: "There are no posts yet.", photosTitle: "Photos on the water", photosText: "Agree on a date, route and vessel. You can add a photographer in the charter calculator.", chooseYacht: "Choose a yacht" },
    zh: { documentNote: "此页面提供简要信息。", requestDocument: "索取完整文件", noPosts: "暂无文章。", photosTitle: "水上摄影", photosText: "请确认时间、航线和船只。您可以在租船费用计算器中添加摄影师。", chooseYacht: "选择游艇" },
  },
} as const satisfies Record<string, Record<Language, unknown>>;

export type UiMessages = {
  [Key in keyof typeof uiMessages]: (typeof uiMessages)[Key][Language];
};

export function uiFor(language: Language): UiMessages {
  return Object.fromEntries(Object.entries(uiMessages).map(([key, value]) => [key, value[language]])) as UiMessages;
}
