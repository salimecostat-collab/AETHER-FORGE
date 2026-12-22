# AETHER FORGE 0.7–0.8 — حزمة التطوير

هذه الحزمة تحدد المرحلتين التاليتين من مشروع AETHER FORGE:

- **0.7 — Plugin SDK & Extensions:** إضافة آمنة قابلة للتوسعة، مع واجهة SDK، وملفات manifest، وصلاحيات واضحة، وعزل WASM عبر Wasmtime.
- **0.8 — Advanced AI Agents:** تنسيق وكلاء الذكاء الاصطناعي المتخصصين للعمل على المشاهد والمستويات والأصول والمواد والحركة والصوت والاختبار.

## طريقة الاستخدام في Google AI Studio

1. افتح مساحة المشروع التي تحتوي على ملفات AETHER FORGE.
2. ارفع الحزم السابقة مع هذه الحزمة، لا ترفع هذه الحزمة وحدها. ارفع ملفات المصدر التي أنتجتها المراحل السابقة وأي تغييرات فعلية نفذتها.
3. اطلب من النموذج قراءة `PROJECT_SPEC.json` و`SOURCE_TREE.txt` وملفات المصدر الفعلية، ثم قراءة هذا المجلد.
4. ابدأ بتنفيذ **0.7A فقط**: manifest + validation + plugin registry + lifecycle interfaces، من دون تشغيل WASM غير موثوق بعد.
5. بعد نجاح اختبارات 0.7A، نفّذ WASM runtime isolation وpermission enforcement.
6. لا تبدأ 0.8 قبل استقرار واجهة الإضافات. نفّذ 0.8A orchestration contracts وmock agents أولاً.
7. انسخ التغييرات الناتجة إلى مستودع Rust محلي، وشغّل `cargo fmt`, `cargo clippy`, `cargo test` وعمليات البناء على Windows وLinux.

## قواعد مهمة

- هذه الحزمة **مواصفات وأوامر تنفيذ** وليست ادعاءً بأن المرحلتين قد نُفذتا.
- لا تضع إضافات WASM غير موثوقة داخل صلاحيات النظام مباشرة.
- لا تمنح الوكيل وصولاً مباشراً إلى ذاكرة Bevy أو World؛ استخدم AETHER typed APIs.
- لا تعتبر استدعاء نموذج لغوي أو تعديل prompt تدريباً فعلياً للنموذج.
- أي عملية حذف واسعة، أو تعديل مشروع كبير، أو نشر خارجي تتطلب موافقة بشرية.
- كل ميزة يجب أن تحمل حالة: Planned / In Development / Implemented / Tested / Production Ready.

## الملفات

- `01_MASTER_IMPLEMENTATION_PROMPT.md`: أمر التنفيذ الرئيسي لـ Google AI Studio.
- `02_PLUGIN_MANIFEST_SCHEMA.json`: مخطط manifest للإضافات.
- `03_PLUGIN_PERMISSIONS.md`: نموذج الصلاحيات والأمان.
- `04_PLUGIN_SDK_CONTRACT.md`: عقد SDK وواجهة المضيف.
- `05_PLUGIN_LIFECYCLE_COMPATIBILITY.md`: دورة الحياة والتوافق.
- `06_PLUGIN_SECURITY_TESTS.md`: اختبارات الأمان والقبول.
- `07_AGENT_ORCHESTRATION.md`: بنية تنسيق الوكلاء.
- `08_AGENT_CONTRACTS.json`: عقود الوكلاء والمهام.
- `09_AGENT_WORKFLOWS.md`: سير العمل متعدد الوكلاء.
- `10_ACCEPTANCE_TESTS.md`: معايير قبول المرحلتين.
- `11_RELEASE_STATUS_TEMPLATE.md`: قالب تتبع الحالة.
