# AETHER FORGE 0.1 — Google AI Studio handoff

هذه الحزمة مهيأة لتسليم مشروع AETHER FORGE إلى Google AI Studio كمواصفات ومصدر مشروع.
ملاحظة: Google AI Studio ليس بيئة بناء Rust/Cargo كاملة؛ استخدمه لتخطيط وتوليد/مراجعة واجهة الويب أو الكود المساعد، ثم ابنِ تطبيق Rust محلياً باستخدام Cargo.

## طريقة الاستخدام
1. افتح Google AI Studio ثم Build أو Chat حسب نوع العمل المتاح في حسابك.
2. ارفع ملفات هذه الحزمة أو الصق محتوى `AETHER_FORGE_MASTER_PROMPT.md`.
3. اطلب من النموذج تحليل الملفات أولاً وعدم حذف بنية Rust أو استبدال Bevy.
4. إذا كان هدفك إنشاء واجهة ويب تفاعلية تجريبية، اطلب واجهة منفصلة باسم AETHER Editor Web Prototype، ولا تقدّمها على أنها محرر Rust/Bevy الحقيقي.
5. احتفظ بمشروع Rust الأصلي في مستودع Git مستقل وشغّله عبر `cargo run -p aether-editor`.

## محتويات الحزمة
- `AETHER_FORGE_MASTER_PROMPT.md`: تعليمات رئيسية للوكيل في AI Studio.
- `PROJECT_SPEC.json`: وصف منظم للمشروع.
- `SOURCE_TREE.txt`: شجرة المصدر الحالية.
- `RUST_SOURCE_BUNDLE.md`: مصادر Rust الحالية مجمعة للمراجعة والنسخ.
- `AI_STUDIO_TASKS.md`: مهام التطوير المقترحة على مراحل.
