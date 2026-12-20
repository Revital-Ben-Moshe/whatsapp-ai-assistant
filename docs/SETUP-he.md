<div dir="rtl">

# מדריך הפעלה: בוט וואטסאפ עם AI

המדריך מחבר את הבוט למספר וואטסאפ אמיתי. זמן משוער: 45–60 דקות, פעם אחת.

> **חשוב לפני שמתחילים:** מספר שנרשם ל-WhatsApp Cloud API מתנתק מאפליקציית הוואטסאפ בטלפון. משתמשים במספר שלא פעיל בוואטסאפ, או מוחקים ממנו קודם את החשבון באפליקציה.

## מה צריך
- חשבון פייסבוק אישי (לכניסה ל-Meta).
- מספר הטלפון לבוט, עם אפשרות לקבל SMS או שיחה לאימות.
- חשבון ב-[Netlify](https://app.netlify.com) (חינמי) וחשבון GitHub.
- חשבון ב-[Claude Console](https://console.anthropic.com) עם אמצעי תשלום.

## שלב 1 · מפתח Claude (5 דקות)
1. נכנסים ל-console.anthropic.com ← **API keys** ← **Create key**.
2. מעתיקים את המפתח ושומרים אותו בצד. אסור לשלוח אותו בצ'אט או לשמור בקובץ בריפו.
3. ב-**Billing** מגדירים תקרת הוצאה חודשית, למשל 20$.

## שלב 2 · אפליקציה ב-Meta (15 דקות)
1. נכנסים ל-[developers.facebook.com](https://developers.facebook.com) ← **My Apps** ← **Create App**.
2. סוג השימוש: **Connect with customers through WhatsApp**. אם אין Business Portfolio, יוצרים אחד בשם העסק.
3. בתפריט **WhatsApp ← API Setup** לוחצים **Add phone number**, מזינים את המספר של הבוט, את שם התצוגה (למשל "רויטל בן משה · AI לעסקים") ומאמתים בקוד SMS.
4. מעתיקים את **Phone number ID** (מספר ארוך, לא מספר הטלפון).
5. **App settings ← Basic** ← מעתיקים את **App secret**.

## שלב 3 · טוקן קבוע (10 דקות)
הטוקן שמופיע בדף API Setup פג תוקף אחרי 24 שעות, לכן יוצרים טוקן קבוע:
1. [business.facebook.com](https://business.facebook.com) ← **Settings ← Users ← System users** ← **Add**, תפקיד **Admin**.
2. **Assign assets** ← בוחרים את האפליקציה, הרשאה **Full control**.
3. **Generate new token** ← בוחרים את האפליקציה, תוקף **Never**, הרשאות `whatsapp_business_messaging` ו-`whatsapp_business_management`.
4. מעתיקים את הטוקן ושומרים בצד.

## שלב 4 · העלאה ל-Netlify (10 דקות)
1. ב-Netlify: **Add new site ← Import an existing project ← GitHub** ← בוחרים את הריפו `whatsapp-ai-assistant`.
2. **Site configuration ← Environment variables** ← מוסיפים את המשתנים מהקובץ `.env.example`:

| משתנה | מה שמים |
|---|---|
| `ANTHROPIC_API_KEY` | המפתח משלב 1 |
| `WHATSAPP_PHONE_NUMBER_ID` | Phone number ID משלב 2 |
| `WHATSAPP_ACCESS_TOKEN` | הטוקן הקבוע משלב 3 |
| `META_APP_SECRET` | App secret משלב 2 |
| `WHATSAPP_VERIFY_TOKEN` | מחרוזת אקראית ארוכה שתמציאי |
| `ADMIN_TOKEN` | עוד מחרוזת אקראית ארוכה, לצפייה בלידים |

3. **Deploys ← Trigger deploy**. כתובת האתר תיראה בערך כך: `https://xxxx.netlify.app`.

## שלב 5 · חיבור ה-Webhook (5 דקות)
1. ב-Meta: **WhatsApp ← Configuration ← Webhook ← Edit**.
2. **Callback URL:** `https://xxxx.netlify.app/webhook`
3. **Verify token:** אותה מחרוזת שהוגדרה ב-`WHATSAPP_VERIFY_TOKEN`.
4. **Verify and save**, ואחר כך **Manage** ← מסמנים **messages**.
5. אם האפליקציה במצב Development: בדף **App settings** מעבירים ל-**Live** (צריך קישור למדיניות פרטיות, אפשר דף פשוט באתר).

## שלב 6 · בדיקה
1. מטלפון אחר שולחים לבוט "היי, יש לי משרד רואי חשבון".
2. תוך כמה שניות אמורה להגיע תשובה.
3. אם אין תשובה: Netlify ← **Logs ← Functions ← whatsapp** מראה את השגיאה.

## לידים
- כל ליד נשמר באחסון של Netlify.
- לצפייה בלידים: פונים לכתובת `https://xxxx.netlify.app/leads` עם הכותרת `Authorization: Bearer <ADMIN_TOKEN>`.
- **התראה לוואטסאפ האישי (רשות):** ב-Meta יוצרים תבנית הודעה מסוג Utility בשם `new_lead` בעברית עם 4 משתנים ({{1}} סוג, {{2}} שם, {{3}} טלפון, {{4}} סיכום). אחרי אישור התבנית מגדירים `OWNER_WHATSAPP` (המספר האישי בפורמט 9725XXXXXXXX) ו-`LEAD_TEMPLATE_NAME=new_lead`.

## עדכון התוכן
תמונת הפתיחה שנשלחת לפונה חדש היא `public/welcome.jpg`. כדי להחליף אותה שומרים תמונה חדשה באותו שם (JPG או PNG, עד 5MB).

מה שהבוט יודע כתוב בקובץ `knowledge/business.md`. משנים שם, שומרים, ו-Netlify מעלה גרסה חדשה לבד.

## עלויות
- **Claude:** כמה אגורות לכל תשובה.
- **Netlify:** החבילה החינמית מספיקה.
- **WhatsApp:** מענה ללקוח שפנה לא עולה כסף. הודעות תבנית יזומות, כמו התראה על ליד, עולות כמה אגורות לפי המחירון של Meta לישראל.

</div>
