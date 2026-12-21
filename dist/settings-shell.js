/* Shared Settings shell.

   One file used by every dashboard in the product family, so the Settings experience is consistent.

   Design and interaction are ported from the Task-system (the shared skill library
   v3.4-22) via the D-01 skill library — `setting-sidebar-menu` for the reorder/rename/
   hide editor and `shell-sidebar-nav` for the three-step visibility gate.

   Each dashboard supplies an adapter; nothing here knows a dashboard's domain.

   Security rule, enforced here and asserted in tests: hiding a module is UI
   configuration only. It never grants or revokes a permission — the host's own
   authorization stays authoritative, and admin-only modules cannot be hidden at all. */
(function (root) {
  'use strict';

  const LOCALES = ['en-AU', 'zh-CN', 'ar', 'vi', 'yue-HK', 'pa', 'el', 'it', 'hi', 'tl', 'ko'];
  const RTL = ['ar'];

  /* Key-major rows: a locale that is missing a value is a structural error, not a
     silent English fallback. Mirrors the dictionary shape used by customer-i18n.js. */
  const ROWS = {
    title: ['Settings', '设置', 'الإعدادات', 'Cài đặt', '設定', 'ਸੈਟਿੰਗਾਂ', 'Ρυθμίσεις', 'Impostazioni', 'सेटिंग्स', 'Mga Setting', '설정'],
    subtitle: ['Workspace configuration, branding and access.', '工作区配置、品牌与访问权限。', 'إعدادات مساحة العمل والعلامة التجارية والوصول.', 'Cấu hình không gian làm việc, thương hiệu và quyền truy cập.', '工作區設定、品牌同存取權限。', 'ਵਰਕਸਪੇਸ ਸੰਰਚਨਾ, ਬ੍ਰਾਂਡਿੰਗ ਅਤੇ ਪਹੁੰਚ।', 'Διαμόρφωση χώρου εργασίας, επωνυμίας και πρόσβασης.', 'Configurazione dello spazio di lavoro, brand e accessi.', 'कार्यक्षेत्र कॉन्फ़िगरेशन, ब्रांडिंग और पहुँच।', 'Konpigurasyon ng workspace, branding at access.', '워크스페이스 구성, 브랜드 및 접근 권한.'],
    tabSidebar: ['Sidebar control', '侧边栏管理', 'التحكم في الشريط الجانبي', 'Quản lý thanh bên', '側邊欄管理', 'ਸਾਈਡਬਾਰ ਕੰਟਰੋਲ', 'Έλεγχος πλαϊνής στήλης', 'Gestione barra laterale', 'साइडबार नियंत्रण', 'Kontrol ng sidebar', '사이드바 관리'],
    tabBrand: ['Brand', '品牌', 'العلامة التجارية', 'Thương hiệu', '品牌', 'ਬ੍ਰਾਂਡ', 'Επωνυμία', 'Brand', 'ब्रांड', 'Brand', '브랜드'],
    tabFont: ['Font', '字体', 'الخط', 'Phông chữ', '字體', 'ਫ਼ੌਂਟ', 'Γραμματοσειρά', 'Carattere', 'फ़ॉन्ट', 'Font', '글꼴'],
    tabLanguage: ['Language', '语言', 'اللغة', 'Ngôn ngữ', '語言', 'ਭਾਸ਼ਾ', 'Γλώσσα', 'Lingua', 'भाषा', 'Wika', '언어'],
    tabPermissions: ['Permissions', '权限', 'الصلاحيات', 'Phân quyền', '權限', 'ਅਧਿਕਾਰ', 'Δικαιώματα', 'Permessi', 'अनुमतियाँ', 'Mga pahintulot', '권한'],
    tabIntegrations: ['Integrations', '集成', 'التكاملات', 'Tích hợp', '整合', 'ਇੰਟੀਗ੍ਰੇਸ਼ਨ', 'Ενσωματώσεις', 'Integrazioni', 'एकीकरण', 'Mga integrasyon', '연동'],
    tabSync: ['Synchronisation', '同步', 'المزامنة', 'Đồng bộ', '同步', 'ਸਿੰਕ੍ਰੋਨਾਈਜ਼ੇਸ਼ਨ', 'Συγχρονισμός', 'Sincronizzazione', 'सिंक्रनाइज़ेशन', 'Sinkronisasyon', '동기화'],
    tabBackup: ['Backup / restore', '备份 / 恢复', 'النسخ الاحتياطي / الاستعادة', 'Sao lưu / khôi phục', '備份 / 還原', 'ਬੈਕਅੱਪ / ਰੀਸਟੋਰ', 'Αντίγραφα / επαναφορά', 'Backup / ripristino', 'बैकअप / पुनर्स्थापना', 'Backup / pagbawi', '백업 / 복원'],
    tabHistory: ['Change history', '变更记录', 'سجل التغييرات', 'Lịch sử thay đổi', '變更紀錄', 'ਤਬਦੀਲੀ ਇਤਿਹਾਸ', 'Ιστορικό αλλαγών', 'Cronologia modifiche', 'परिवर्तन इतिहास', 'Kasaysayan ng pagbabago', '변경 이력'],
    sidebarHint: ['Reorder, rename or hide the modules in the sidebar. Changes apply after you save.', '调整侧边栏模块的顺序、名称或显示状态。保存后生效。', 'أعد ترتيب وحدات الشريط الجانبي أو أعد تسميتها أو أخفها. تُطبّق التغييرات بعد الحفظ.', 'Sắp xếp lại, đổi tên hoặc ẩn các mục trên thanh bên. Thay đổi có hiệu lực sau khi lưu.', '調整側邊欄模組嘅次序、名稱或顯示狀態。儲存之後先生效。', 'ਸਾਈਡਬਾਰ ਮੌਡਿਊਲ ਮੁੜ-ਕ੍ਰਮਬੱਧ ਕਰੋ, ਨਾਮ ਬਦਲੋ ਜਾਂ ਲੁਕਾਓ। ਸੰਭਾਲਣ ਮਗਰੋਂ ਲਾਗੂ ਹੋਵੇਗਾ।', 'Αναδιατάξτε, μετονομάστε ή αποκρύψτε τις ενότητες. Οι αλλαγές ισχύουν μετά την αποθήκευση.', 'Riordina, rinomina o nascondi i moduli della barra laterale. Le modifiche si applicano dopo il salvataggio.', 'साइडबार मॉड्यूल को पुनः क्रमित करें, नाम बदलें या छिपाएँ। सहेजने के बाद लागू होगा।', 'Ayusin, palitan ang pangalan o itago ang mga module sa sidebar. Ilalapat pagkatapos mag-save.', '사이드바 모듈의 순서와 이름, 표시 여부를 변경합니다. 저장 후 적용됩니다.'],
    uiOnly: ['Hiding a module only changes this sidebar. It does not grant or remove any permission.', '隐藏模块仅影响侧边栏显示，不会授予或移除任何权限。', 'إخفاء وحدة يغيّر هذا الشريط الجانبي فقط ولا يمنح أو يزيل أي صلاحية.', 'Ẩn một mục chỉ thay đổi thanh bên. Việc này không cấp hay thu hồi bất kỳ quyền nào.', '隱藏模組只會影響側邊欄顯示，唔會授予或移除任何權限。', 'ਮੌਡਿਊਲ ਲੁਕਾਉਣ ਨਾਲ ਸਿਰਫ਼ ਸਾਈਡਬਾਰ ਬਦਲਦਾ ਹੈ; ਕੋਈ ਅਧਿਕਾਰ ਨਹੀਂ ਦਿੱਤਾ ਜਾਂ ਹਟਾਇਆ ਜਾਂਦਾ।', 'Η απόκρυψη αλλάζει μόνο αυτή τη στήλη. Δεν χορηγεί ούτε αφαιρεί δικαιώματα.', 'Nascondere un modulo cambia solo questa barra laterale. Non concede né revoca permessi.', 'मॉड्यूल छिपाने से केवल साइडबार बदलता है। इससे कोई अनुमति नहीं मिलती या हटती।', 'Ang pagtago ay nagbabago lamang ng sidebar. Hindi ito nagbibigay o nag-aalis ng pahintulot.', '모듈을 숨겨도 사이드바 표시만 바뀌며 권한은 부여되거나 회수되지 않습니다.'],
    colOrder: ['Order', '顺序', 'الترتيب', 'Thứ tự', '次序', 'ਕ੍ਰਮ', 'Σειρά', 'Ordine', 'क्रम', 'Pagkakasunod', '순서'],
    colModule: ['Module', '模块', 'الوحدة', 'Mục', '模組', 'ਮੌਡਿਊਲ', 'Ενότητα', 'Modulo', 'मॉड्यूल', 'Module', '모듈'],
    colName: ['Display name', '显示名称', 'الاسم المعروض', 'Tên hiển thị', '顯示名稱', 'ਦਿਖਾਇਆ ਨਾਮ', 'Εμφανιζόμενο όνομα', 'Nome visualizzato', 'प्रदर्शित नाम', 'Pangalang ipinapakita', '표시 이름'],
    colVisible: ['Visible', '显示', 'الظهور', 'Hiển thị', '顯示', 'ਦਿੱਖ', 'Ορατό', 'Visibile', 'दृश्यता', 'Nakikita', '표시'],
    moveUp: ['Move up', '上移', 'تحريك لأعلى', 'Di chuyển lên', '上移', 'ਉੱਪਰ ਭੇਜੋ', 'Μετακίνηση πάνω', 'Sposta su', 'ऊपर ले जाएँ', 'Ilipat pataas', '위로 이동'],
    moveDown: ['Move down', '下移', 'تحريك لأسفل', 'Di chuyển xuống', '下移', 'ਹੇਠਾਂ ਭੇਜੋ', 'Μετακίνηση κάτω', 'Sposta giù', 'नीचे ले जाएँ', 'Ilipat pababa', '아래로 이동'],
    hide: ['Hide', '隐藏', 'إخفاء', 'Ẩn', '隱藏', 'ਲੁਕਾਓ', 'Απόκρυψη', 'Nascondi', 'छिपाएँ', 'Itago', '숨기기'],
    restore: ['Restore', '恢复显示', 'استعادة', 'Hiện lại', '回復顯示', 'ਬਹਾਲ ਕਰੋ', 'Επαναφορά', 'Ripristina', 'पुनः दिखाएँ', 'Ibalik', '다시 표시'],
    hidden: ['Hidden', '已隐藏', 'مخفي', 'Đã ẩn', '已隱藏', 'ਲੁਕਿਆ', 'Κρυφό', 'Nascosto', 'छिपा', 'Nakatago', '숨김'],
    adminOnly: ['Admin only', '仅管理员', 'للمسؤول فقط', 'Chỉ quản trị viên', '只限管理員', 'ਸਿਰਫ਼ ਐਡਮਿਨ', 'Μόνο διαχειριστής', 'Solo admin', 'केवल व्यवस्थापक', 'Admin lamang', '관리자 전용'],
    adminOnlyHint: ['Admin-only modules cannot be hidden.', '仅管理员模块无法隐藏。', 'لا يمكن إخفاء الوحدات المخصصة للمسؤول.', 'Không thể ẩn mục chỉ dành cho quản trị viên.', '只限管理員嘅模組唔可以隱藏。', 'ਸਿਰਫ਼ ਐਡਮਿਨ ਵਾਲੇ ਮੌਡਿਊਲ ਲੁਕਾਏ ਨਹੀਂ ਜਾ ਸਕਦੇ।', 'Οι ενότητες μόνο για διαχειριστή δεν αποκρύπτονται.', 'I moduli solo-admin non possono essere nascosti.', 'केवल-व्यवस्थापक मॉड्यूल छिपाए नहीं जा सकते।', 'Hindi maitatago ang mga module na admin lamang.', '관리자 전용 모듈은 숨길 수 없습니다.'],
    renamePlaceholder: ['Shipped name', '默认名称', 'الاسم الأصلي', 'Tên mặc định', '預設名稱', 'ਮੂਲ ਨਾਮ', 'Αρχικό όνομα', 'Nome originale', 'मूल नाम', 'Orihinal na pangalan', '기본 이름'],
    renameHint: ['Leave blank to use the shipped name.', '留空则使用默认名称。', 'اتركه فارغًا لاستخدام الاسم الأصلي.', 'Để trống để dùng tên mặc định.', '留空就會用預設名稱。', 'ਮੂਲ ਨਾਮ ਵਰਤਣ ਲਈ ਖਾਲੀ ਛੱਡੋ।', 'Αφήστε το κενό για το αρχικό όνομα.', 'Lascia vuoto per usare il nome originale.', 'मूल नाम के लिए खाली छोड़ें।', 'Iwanang blangko para gamitin ang orihinal.', '비워 두면 기본 이름을 사용합니다.'],
    save: ['Save changes', '保存更改', 'حفظ التغييرات', 'Lưu thay đổi', '儲存變更', 'ਬਦਲਾਅ ਸੰਭਾਲੋ', 'Αποθήκευση αλλαγών', 'Salva modifiche', 'परिवर्तन सहेजें', 'I-save ang pagbabago', '변경 사항 저장'],
    resetDefaults: ['Restore defaults', '恢复默认', 'استعادة الافتراضي', 'Khôi phục mặc định', '還原預設', 'ਡਿਫਾਲਟ ਬਹਾਲ ਕਰੋ', 'Επαναφορά προεπιλογών', 'Ripristina predefiniti', 'डिफ़ॉल्ट पुनर्स्थापित करें', 'Ibalik sa default', '기본값 복원'],
    saved: ['Sidebar saved.', '侧边栏已保存。', 'تم حفظ الشريط الجانبي.', 'Đã lưu thanh bên.', '側邊欄已儲存。', 'ਸਾਈਡਬਾਰ ਸੰਭਾਲ ਲਿਆ ਗਿਆ।', 'Η πλαϊνή στήλη αποθηκεύτηκε.', 'Barra laterale salvata.', 'साइडबार सहेज दिया गया।', 'Na-save ang sidebar.', '사이드바가 저장되었습니다.'],
    noChanges: ['Nothing to save.', '没有需要保存的更改。', 'لا يوجد ما يُحفظ.', 'Không có thay đổi nào để lưu.', '冇嘢需要儲存。', 'ਸੰਭਾਲਣ ਲਈ ਕੁਝ ਨਹੀਂ ਹੈ।', 'Δεν υπάρχει κάτι για αποθήκευση.', 'Nessuna modifica da salvare.', 'सहेजने के लिए कुछ नहीं है।', 'Walang i-save.', '저장할 변경 사항이 없습니다.'],
    resetDone: ['Sidebar restored to defaults.', '侧边栏已恢复默认。', 'تمت استعادة الشريط الجانبي الافتراضي.', 'Đã khôi phục thanh bên về mặc định.', '側邊欄已還原預設。', 'ਸਾਈਡਬਾਰ ਡਿਫਾਲਟ ਉੱਤੇ ਬਹਾਲ ਹੋ ਗਿਆ।', 'Η πλαϊνή στήλη επανήλθε στις προεπιλογές.', 'Barra laterale ripristinata.', 'साइडबार डिफ़ॉल्ट पर लौटा।', 'Naibalik sa default ang sidebar.', '사이드바가 기본값으로 복원되었습니다.'],
    cannotHide: ['That module cannot be hidden.', '该模块无法隐藏。', 'لا يمكن إخفاء هذه الوحدة.', 'Không thể ẩn mục này.', '呢個模組唔可以隱藏。', 'ਇਹ ਮੌਡਿਊਲ ਲੁਕਾਇਆ ਨਹੀਂ ਜਾ ਸਕਦਾ।', 'Αυτή η ενότητα δεν αποκρύπτεται.', 'Questo modulo non può essere nascosto.', 'यह मॉड्यूल छिपाया नहीं जा सकता।', 'Hindi maitatago ang module na ito.', '이 모듈은 숨길 수 없습니다.'],
    adminRequired: ['Administrator access is required for these settings.', '这些设置需要管理员权限。', 'تتطلب هذه الإعدادات صلاحية المسؤول.', 'Các cài đặt này yêu cầu quyền quản trị viên.', '呢啲設定需要管理員權限。', 'ਇਹਨਾਂ ਸੈਟਿੰਗਾਂ ਲਈ ਐਡਮਿਨ ਪਹੁੰਚ ਲੋੜੀਂਦੀ ਹੈ।', 'Απαιτείται πρόσβαση διαχειριστή.', 'È richiesto l’accesso amministratore.', 'इन सेटिंग्स के लिए व्यवस्थापक पहुँच आवश्यक है।', 'Kailangan ng admin access.', '이 설정에는 관리자 권한이 필요합니다.'],
    colStatus: ['Status', '状态', 'الحالة', 'Trạng thái', '狀態', 'ਸਥਿਤੀ', 'Κατάσταση', 'Stato', 'स्थिति', 'Status', '상태'],
    colWhen: ['When', '时间', 'الوقت', 'Thời điểm', '時間', 'ਸਮਾਂ', 'Πότε', 'Quando', 'कब', 'Kailan', '시점'],
    colDetail: ['Detail', '详情', 'التفاصيل', 'Chi tiết', '詳情', 'ਵੇਰਵਾ', 'Λεπτομέρεια', 'Dettaglio', 'विवरण', 'Detalye', '세부 정보'],
    colAction: ['Action', '操作', 'الإجراء', 'Hành động', '操作', 'ਕਾਰਵਾਈ', 'Ενέργεια', 'Azione', 'कार्रवाई', 'Aksyon', '작업'],
    lastSync: ['Last synchronised', '上次同步', 'آخر مزامنة', 'Đồng bộ lần cuối', '上次同步', 'ਆਖ਼ਰੀ ਸਿੰਕ', 'Τελευταίος συγχρονισμός', 'Ultima sincronizzazione', 'अंतिम सिंक', 'Huling sync', '마지막 동기화'],
    syncNow: ['Synchronise now', '立即同步', 'مزامنة الآن', 'Đồng bộ ngay', '立即同步', 'ਹੁਣੇ ਸਿੰਕ ਕਰੋ', 'Συγχρονισμός τώρα', 'Sincronizza ora', 'अभी सिंक करें', 'Mag-sync ngayon', '지금 동기화'],
    connected: ['Connected', '已连接', 'متصل', 'Đã kết nối', '已連接', 'ਜੁੜਿਆ', 'Συνδεδεμένο', 'Connesso', 'कनेक्टेड', 'Nakakonekta', '연결됨'],
    notConfigured: ['Not configured', '未配置', 'غير مُهيأ', 'Chưa cấu hình', '未設定', 'ਸੰਰਚਿਤ ਨਹੀਂ', 'Μη ρυθμισμένο', 'Non configurato', 'कॉन्फ़िगर नहीं', 'Hindi naka-configure', '미설정'],
    noSecrets: ['Connection status only. Keys and secrets are never shown here.', '仅显示连接状态，绝不展示密钥或机密信息。', 'حالة الاتصال فقط. لا تُعرض المفاتيح أو الأسرار هنا أبدًا.', 'Chỉ hiển thị trạng thái kết nối. Khóa và thông tin bí mật không bao giờ hiển thị ở đây.', '只顯示連線狀態，絕對唔會展示密鑰或機密資料。', 'ਸਿਰਫ਼ ਕਨੈਕਸ਼ਨ ਸਥਿਤੀ। ਕੁੰਜੀਆਂ ਜਾਂ ਗੁਪਤ ਜਾਣਕਾਰੀ ਇੱਥੇ ਕਦੇ ਨਹੀਂ ਦਿਖਾਈ ਜਾਂਦੀ।', 'Μόνο κατάσταση σύνδεσης. Κλειδιά και μυστικά δεν εμφανίζονται ποτέ εδώ.', 'Solo stato della connessione. Chiavi e segreti non vengono mai mostrati qui.', 'केवल कनेक्शन स्थिति। कुंजियाँ या गोपनीय जानकारी यहाँ कभी नहीं दिखाई जातीं।', 'Status ng koneksyon lamang. Hindi kailanman ipinapakita ang mga key o lihim dito.', '연결 상태만 표시합니다. 키나 비밀 정보는 이곳에 표시되지 않습니다.'],
    exportData: ['Export data', '导出数据', 'تصدير البيانات', 'Xuất dữ liệu', '匯出資料', 'ਡਾਟਾ ਐਕਸਪੋਰਟ ਕਰੋ', 'Εξαγωγή δεδομένων', 'Esporta dati', 'डेटा निर्यात करें', 'I-export ang data', '데이터 내보내기'],
    backupNote: ['This exports the data held in this browser. It is not a server-side production backup.', '此操作仅导出本浏览器中的数据，并非服务器端的生产备份。', 'يُصدّر هذا البيانات المحفوظة في هذا المتصفح، وليس نسخة احتياطية إنتاجية على الخادم.', 'Thao tác này xuất dữ liệu lưu trong trình duyệt này. Đây không phải bản sao lưu sản xuất phía máy chủ.', '呢個操作只會匯出呢個瀏覽器入面嘅資料，唔係伺服器端嘅正式備份。', 'ਇਹ ਇਸ ਬਰਾਊਜ਼ਰ ਵਿਚਲਾ ਡਾਟਾ ਐਕਸਪੋਰਟ ਕਰਦਾ ਹੈ। ਇਹ ਸਰਵਰ-ਸਾਈਡ ਪ੍ਰੋਡਕਸ਼ਨ ਬੈਕਅੱਪ ਨਹੀਂ ਹੈ।', 'Εξάγει τα δεδομένα αυτού του προγράμματος περιήγησης. Δεν είναι αντίγραφο ασφαλείας διακομιστή.', 'Esporta i dati presenti in questo browser. Non è un backup di produzione lato server.', 'यह इस ब्राउज़र में रखा डेटा निर्यात करता है। यह सर्वर-साइड प्रोडक्शन बैकअप नहीं है।', 'Ini-export nito ang datos sa browser na ito. Hindi ito server-side na production backup.', '이 브라우저에 저장된 데이터를 내보냅니다. 서버 측 운영 백업이 아닙니다.'],
    noHistory: ['No changes recorded yet.', '暂无变更记录。', 'لم تُسجَّل أي تغييرات بعد.', 'Chưa ghi nhận thay đổi nào.', '未有變更紀錄。', 'ਅਜੇ ਕੋਈ ਤਬਦੀਲੀ ਦਰਜ ਨਹੀਂ ਹੈ।', 'Δεν έχουν καταγραφεί αλλαγές.', 'Nessuna modifica registrata.', 'अभी कोई परिवर्तन दर्ज नहीं है।', 'Wala pang naitalang pagbabago.', '아직 기록된 변경 사항이 없습니다.'],
    unsaved: ['You have unsaved sidebar changes.', '您有尚未保存的侧边栏更改。', 'لديك تغييرات غير محفوظة في الشريط الجانبي.', 'Bạn có thay đổi thanh bên chưa lưu.', '你有未儲存嘅側邊欄變更。', 'ਤੁਹਾਡੇ ਕੋਲ ਨਾ-ਸੰਭਾਲੇ ਸਾਈਡਬਾਰ ਬਦਲਾਅ ਹਨ।', 'Έχετε μη αποθηκευμένες αλλαγές.', 'Hai modifiche non salvate.', 'आपके पास असहेजे साइडबार परिवर्तन हैं।', 'May hindi pa na-save na pagbabago.', '저장하지 않은 사이드바 변경 사항이 있습니다.']
  };

  const byLocale = {};
  LOCALES.forEach((code, i) => {
    const bucket = byLocale[code] = {};
    Object.keys(ROWS).forEach(key => {
      const values = ROWS[key];
      if (values.length !== LOCALES.length) throw new Error('settings-shell: ' + key + ' covers ' + values.length + ' of ' + LOCALES.length + ' locales');
      bucket[key] = values[i];
    });
  });

  let adapter = null;
  const missing = new Set();

  function locale() {
    let value = '';
    try { value = (adapter && adapter.languageKey && localStorage.getItem(adapter.languageKey)) || ''; } catch (_) { /* private mode */ }
    value = value || (document.documentElement && document.documentElement.lang) || 'en-AU';
    if (LOCALES.indexOf(value) !== -1) return value;
    const base = String(value).split('-')[0];
    for (let i = 0; i < LOCALES.length; i++) if (LOCALES[i].split('-')[0] === base) return LOCALES[i];
    return 'en-AU';
  }
  function dir() { return RTL.indexOf(locale()) !== -1 ? 'rtl' : 'ltr'; }
  function T(key) {
    const bucket = byLocale[locale()];
    if (bucket && bucket[key] !== undefined) return bucket[key];
    const token = locale() + '.' + key;
    if (!missing.has(token)) { missing.add(token); console.warn('[settings-shell] Missing translation: ' + token); }
    return byLocale['en-AU'][key] !== undefined ? byLocale['en-AU'][key] : key;
  }

  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------------------------------------------------------- sidebar draft */
  let draft = null;

  function baseline() {
    const saved = adapter.readNav() || {};
    const registry = adapter.modules();
    const savedOrder = Array.isArray(saved.order) ? saved.order.filter(id => registry.some(m => m.id === id)) : [];
    // saved arrangement first, newly shipped modules after it, so a module added in a
    // later release appears at the end instead of vanishing behind a stale order
    const order = savedOrder.concat(registry.map(m => m.id).filter(id => savedOrder.indexOf(id) === -1));
    return {
      order: order,
      labels: Object.assign({}, saved.labels || {}),
      hidden: Object.assign({}, saved.hidden || {})
    };
  }
  function ensureDraft() { if (!draft) draft = baseline(); return draft; }
  function discard() { draft = null; }

  function rows() {
    const d = ensureDraft();
    const registry = adapter.modules();
    const find = id => registry.filter(m => m.id === id)[0];
    const list = d.order.map(find).filter(Boolean);
    return list.map((m, index) => ({
      key: m.id,
      icon: m.icon || '',
      base: m.label,
      label: d.labels[m.id] || '',
      renamed: !!d.labels[m.id],
      visible: !d.hidden[m.id],
      adminOnly: !!m.adminOnly,
      canMoveUp: index > 0,
      canMoveDown: index < list.length - 1,
      index: index
    }));
  }

  function move(index, delta) {
    const d = ensureDraft();
    const next = index + delta;
    if (index < 0 || next < 0 || index >= d.order.length || next >= d.order.length) return false;
    const moved = d.order.splice(index, 1)[0];
    d.order.splice(next, 0, moved);
    return true;
  }
  function toggle(key) {
    const d = ensureDraft();
    const module = adapter.modules().filter(m => m.id === key)[0];
    if (!module) return { ok: false, reason: 'unknown' };
    // admin-only modules are structural, never hideable
    if (module.adminOnly) return { ok: false, reason: 'adminOnly' };
    if (d.hidden[key]) delete d.hidden[key]; else d.hidden[key] = true;
    return { ok: true, visible: !d.hidden[key] };
  }
  function rename(key, label) {
    const d = ensureDraft();
    const module = adapter.modules().filter(m => m.id === key)[0];
    if (!module) return false;
    const value = String(label == null ? '' : label).trim();
    // blank, or identical to the shipped name, clears the rename
    if (!value || value === module.label) delete d.labels[key]; else d.labels[key] = value;
    return true;
  }
  function dirty() {
    const a = JSON.stringify(baseline());
    const b = JSON.stringify(ensureDraft());
    return a !== b;
  }
  function resetToDefaults() {
    draft = { order: adapter.modules().map(m => m.id), labels: {}, hidden: {} };
    return draft;
  }
  function commit() {
    const d = ensureDraft();
    // one patch, never a write per arrow press
    adapter.writeNav({ order: d.order.slice(), labels: Object.assign({}, d.labels), hidden: Object.assign({}, d.hidden) });
    draft = null;
    return true;
  }

  /* ---------------------------------------------------------------- rendering */
  function tabStorageKey() { return (adapter.storagePrefix || 'app') + ':settingsTab'; }
  function activeTab(tabs) {
    let saved = '';
    try { saved = localStorage.getItem(tabStorageKey()) || ''; } catch (_) { /* private mode */ }
    return tabs.some(t => t.id === saved) ? saved : (tabs[0] && tabs[0].id);
  }
  function setTab(id) {
    try { localStorage.setItem(tabStorageKey(), id); } catch (_) { /* private mode */ }
    adapter.render();
  }

  function sidebarPanel() {
    const list = rows();
    const body = list.map(r => `<tr data-module="${esc(r.key)}"${r.visible ? '' : ' class="vs-row-hidden"'}>
<td class="vs-ord"><span class="vs-ord-n">${r.index + 1}</span><span class="vs-move">
<button type="button" class="vs-icon-btn" ${r.canMoveUp ? '' : 'disabled'} aria-label="${esc(T('moveUp'))} — ${esc(r.base)}" onclick="CompanySettings.onMove(${r.index},-1)">↑</button>
<button type="button" class="vs-icon-btn" ${r.canMoveDown ? '' : 'disabled'} aria-label="${esc(T('moveDown'))} — ${esc(r.base)}" onclick="CompanySettings.onMove(${r.index},1)">↓</button>
</span></td>
<td class="vs-mod"><span class="vs-mod-icon" aria-hidden="true">${esc(r.icon)}</span><span class="vs-mod-name">${esc(r.base)}</span>${r.adminOnly ? `<span class="vs-badge" title="${esc(T('adminOnlyHint'))}">${esc(T('adminOnly'))}</span>` : ''}${r.visible ? '' : `<span class="vs-badge vs-badge-muted">${esc(T('hidden'))}</span>`}</td>
<td class="vs-name"><input type="text" value="${esc(r.label)}" placeholder="${esc(r.base)}" aria-label="${esc(T('colName'))} — ${esc(r.base)}" oninput="CompanySettings.onRename('${esc(r.key)}',this.value)"></td>
<td class="vs-vis">${r.adminOnly
      ? `<span class="vs-locked" title="${esc(T('adminOnlyHint'))}">—</span>`
      : `<button type="button" class="vs-btn vs-btn-soft" aria-pressed="${r.visible ? 'false' : 'true'}" onclick="CompanySettings.onToggle('${esc(r.key)}')">${esc(r.visible ? T('hide') : T('restore'))}</button>`}</td>
</tr>`).join('');
    return `<section class="vs-card">
<header class="vs-card-head"><div><h2>${esc(T('tabSidebar'))}</h2><p>${esc(T('sidebarHint'))}</p></div></header>
<p class="vs-note" role="note">${esc(T('uiOnly'))}</p>
<div class="vs-table-wrap"><table class="vs-table">
<thead><tr><th scope="col">${esc(T('colOrder'))}</th><th scope="col">${esc(T('colModule'))}</th><th scope="col">${esc(T('colName'))}</th><th scope="col">${esc(T('colVisible'))}</th></tr></thead>
<tbody>${body}</tbody></table></div>
<p class="vs-hint">${esc(T('renameHint'))}</p>
<footer class="vs-actions"><button type="button" class="vs-btn vs-btn-primary" onclick="CompanySettings.onSave()">${esc(T('save'))}</button><button type="button" class="vs-btn vs-btn-ghost" onclick="CompanySettings.onResetDefaults()">${esc(T('resetDefaults'))}</button></footer>
</section>`;
  }

  function render(tabs) {
    const usable = tabs.filter(t => t && t.id && (!t.adminOnly || adapter.isAdmin()));
    const current = activeTab(usable);
    const nav = usable.map(t => `<button type="button" role="tab" id="vs-tab-${esc(t.id)}" aria-selected="${t.id === current}" aria-controls="vs-panel" class="vs-tab${t.id === current ? ' is-active' : ''}" onclick="CompanySettings.setTab('${esc(t.id)}')">${esc(t.label)}</button>`).join('');
    const panel = usable.filter(t => t.id === current)[0];
    const content = panel ? (panel.id === 'sidebar' ? sidebarPanel() : panel.render()) : '';
    return `<div class="vs-settings" data-vs-dir="${dir()}">
<div class="vs-tabs" role="tablist" aria-label="${esc(T('title'))}">${nav}</div>
<div class="vs-panel" id="vs-panel" role="tabpanel" aria-labelledby="vs-tab-${esc(current)}" tabindex="0">${content}</div>
</div>`;
  }

  /* ---------------------------------------------------------------- tabify

     For the single-file dashboards whose Settings markup is static HTML, the cards
     already exist in the DOM. Rather than rewrite hundreds of KB of markup, group
     the existing cards behind the same tab bar and show one at a time. The cards
     and every handler bound to them are untouched. */
  function tabify(options) {
    const host = document.querySelector(options.container);
    if (!host || host.dataset.vsTabified === '1') return false;
    const cards = [...host.querySelectorAll(options.cardSelector)];
    if (!cards.length) return false;
    const key = (options.storagePrefix || 'app') + ':settingsTab';
    const label = card => {
      const h = card.querySelector(options.headingSelector || 'h2,h3');
      return (h && h.textContent.trim()) || '';
    };
    const entries = cards.map((card, i) => ({ card, id: 'c' + i, label: label(card) || ('#' + (i + 1)) }));
    const bar = document.createElement('div');
    bar.className = 'vs-tabs';
    bar.setAttribute('role', 'tablist');
    /* Sit the bar under the view's own heading when there is one, so the page title
       stays above the tabs exactly as it does in the Task-system. */
    const heading = host.querySelector(':scope > .heading');
    if (heading && heading.nextSibling) host.insertBefore(bar, heading.nextSibling);
    else if (heading) host.appendChild(bar);
    else host.parentNode.insertBefore(bar, host);
    host.classList.add('vs-tabified');

    let active = '';
    try { active = localStorage.getItem(key) || ''; } catch (_) { /* private mode */ }
    if (!entries.some(e => e.id === active)) active = entries[0].id;

    function paint() {
      bar.innerHTML = entries.map(e =>
        `<button type="button" role="tab" class="vs-tab${e.id === active ? ' is-active' : ''}" aria-selected="${e.id === active}" data-vs-go="${e.id}">${esc(e.label)}</button>`).join('');
      entries.forEach(e => { e.card.hidden = e.id !== active; });
      bar.querySelectorAll('[data-vs-go]').forEach(btn => {
        btn.onclick = () => {
          active = btn.dataset.vsGo;
          try { localStorage.setItem(key, active); } catch (_) { /* private mode */ }
          paint();
        };
      });
    }
    paint();
    host.dataset.vsTabified = '1';
    /* The host re-renders its cards on language change, so keep the tab labels
       current. The bar lives inside the host, so this observer sees its own writes:
       re-entrancy is guarded and nothing is assigned unless it actually changed,
       otherwise each repaint would retrigger the observer forever. */
    let syncing = false;
    new MutationObserver(() => {
      if (syncing) return;
      syncing = true;
      try {
        entries.forEach(e => {
          const next = label(e.card) || e.label;
          if (next !== e.label) e.label = next;
          const shouldHide = e.id !== active;
          if (e.card.hidden !== shouldHide) e.card.hidden = shouldHide;
        });
        bar.querySelectorAll('[data-vs-go]').forEach((btn, i) => {
          if (entries[i] && btn.textContent !== entries[i].label) btn.textContent = entries[i].label;
        });
      } finally {
        syncing = false;
      }
    }).observe(host, { childList: true, subtree: true, characterData: true });
    return true;
  }

  /* ---------------------------------------------------------------- public API */
  root.CompanySettings = {
    LOCALES: LOCALES,
    rows: ROWS,
    t: T,
    locale: locale,
    dir: dir,
    missing: missing,
    register(next) { adapter = next; return root.CompanySettings; },
    adapter() { return adapter; },
    render: render,
    tabify: tabify,
    sidebarPanel: sidebarPanel,
    card(title, description, body, extra) {
      return `<section class="vs-card"><header class="vs-card-head"><div><h2>${esc(title)}</h2>${description ? `<p>${esc(description)}</p>` : ''}</div>${extra || ''}</header>${body}</section>`;
    },
    esc: esc,
    // sidebar control, per D-01 setting-sidebar-menu
    sidebar: { rows, move, toggle, rename, commit, dirty, baseline, resetToDefaults, discard, readDraft: () => draft },
    setTab: setTab,
    activeTab: activeTab,
    onMove(index, delta) { if (move(index, delta)) adapter.render(); },
    onToggle(key) {
      const result = toggle(key);
      if (!result.ok) { adapter.toast(T(result.reason === 'adminOnly' ? 'cannotHide' : 'cannotHide')); return; }
      adapter.render();
    },
    onRename(key, value) { rename(key, value); },
    onSave() {
      if (!dirty()) { adapter.toast(T('noChanges')); return; }
      commit();
      adapter.toast(T('saved'));
      adapter.render();
    },
    onResetDefaults() { resetToDefaults(); commit(); adapter.toast(T('resetDone')); adapter.render(); }
  };
})(window);
