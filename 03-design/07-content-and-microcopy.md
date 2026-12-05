# Content and Microcopy

**Purpose:** the voice of Wassla in words: tone, a three-language glossary, the key microcopy for the whole product, the assistant's style, and the rules for numbers and dates.
**Owner:** P3 (Experience)
**Related:** [Vision and brand](../00-product/01-vision-and-brand.md) · [Design principles and UX](01-design-principles-and-ux.md) · [Design system](02-design-system.md) · [Screen catalog](04-screen-catalog.md) · [User flows](05-user-flows.md) · [i18n, RTL, accessibility and voice](06-i18n-rtl-accessibility-and-voice-ux.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Notifications catalog](../01-business-logic/11-notifications-catalog.md) · [AI agents behaviour](../01-business-logic/09-ai-agents-behavior.md)

**Status of the translations:** English is the working source. French is a draft for native review. **All darija (Arabic script) strings in this file are `[CONFIRM]`: a native Tunisian speaker must review spelling, register and regional naturalness before release.** Where the catalog fixes an exact English sentence (Passport statement, scores text, Simulation banner word), the English is quoted exactly and the translations are drafts.

Placeholders in angle brackets (for example `<amount>`, `<date>`, `<buyer>`) stand for values inserted by the app. They are always inside the sentence, never joined to it (see [i18n](06-i18n-rtl-accessibility-and-voice-ux.md) section 1.3).

---

## 1. Tone and voice

From [Vision and brand](../00-product/01-vision-and-brand.md) section 8: short, warm, concrete. Say what happens next. Admit simulation clearly.

| Principle | Do | Do not |
|---|---|---|
| **Plain** | "Your money is safe until Claire confirms." | "Escrow disbursement pending." |
| **Respectful** | Address the seller as a capable adult | Over-explain, talk down, or use baby language |
| **Concrete** | "Ship by 10 Dec" | "Soon", "a few days" |
| **Next step** | End with what to do or what happens next | Leave the user guessing |
| **Honest** | "No real money moves in Simulation." | Hide that something is a demo or a delay |
| **Calm** | "We could not read this photo." | Alarm words, capital letters, exclamation marks |
| **Not blaming** | "The code was not accepted." | "You entered a wrong code." |
| **Money first** | When money is involved, say whether it moved | "An error occurred." |
| **Consistent** | One word per concept (glossary below) | Synonyms for the same thing (order, purchase, command) |

**Mechanics**

| Topic | Rule |
|---|---|
| Sentences | One idea per sentence; usually 15 words or fewer; no more than two sentences before an action |
| Reading level | Everyday words; test with participants who read slowly |
| Buttons | Verb first; one to three words where possible; never "OK", "Submit", "Proceed", "Yes", "No" alone (see verbs rule in [principles](01-design-principles-and-ux.md)) |
| Case | Sentence case in English and French; no all capitals; Arabic has no case |
| Punctuation | No exclamation marks in product copy; the assistant may use at most one in a safe, low-stakes moment, never in money, security, dispute, KYC or error. French: a no-break space before ":", ";", "?" and "!"; Arabic: Arabic question mark "؟" and comma "،" |
| Emoji | None in money, status or error text; none in buttons; the assistant uses none at all |
| Jargon | Not in seller-facing text: escrow, ledger, KYC, idempotent, posting, reconciliation. Use the glossary words |
| Names | Use the buyer's first name when known: "Claire", not "the buyer" |
| Gender in Arabic | Prefer neutral wording; where the verb must be gendered the masculine imperative is used as the generic default in this draft `[CONFIRM]` |
| Length | Button: up to about 25 characters. Chip: up to about 24 characters. Error: what happened, effect on money, what to do, in at most two sentences plus a button. Push: title up to about 40 characters, body up to about 100 |
| Lock screen | Notifications show no buyer name and no amount by default; the setting "Show details in notifications" is off by default `[PROPOSED]` (privacy by default) |

---

## 2. Glossary of user-facing terms

The same words are used in the app, buyer page, notifications, emails, receipts and support. "Darija" column is `[CONFIRM]`.

### 2.1 People and things

| Concept | Darija `[CONFIRM]` | French | English | Note |
|---|---|---|---|---|
| Seller | البايع | Vendeur | Seller | |
| Buyer | المشتري | Acheteur | Buyer | In friendly text the buyer's first name |
| Customer (in Books) | الحريف (الحرفاء) | Client | Customer | Books and customer ledger only |
| Payment link | رابط الدفع | Lien de paiement | Payment link | Short form "link": رابط / lien |
| Order | الطلبية | Commande | Order | One word everywhere |
| Parcel | الطرد | Colis | Parcel | |
| Carrier | شركة الشحن | Transporteur | Carrier | |
| Tracking number | رقم التتبع | Numéro de suivi | Tracking number | |
| Shipping | الشحن | Expédition | Shipping | The act of sending |
| Delivery | التوصيل | Livraison | Delivery | Arrival at the buyer |
| Receipt | الوصل | Reçu | Receipt | "Wasl" is the everyday word, and ties to the brand name |
| Proof | الإثبات | Preuve | Proof | Photos, tracking, documents |
| Draft | مسودة | Brouillon | Draft | |
| Partner bank | البنك الشريك | Banque partenaire | Partner bank | Name added when known `[CONFIRM]` |

### 2.2 Money

| Concept | Darija `[CONFIRM]` | French | English | Note |
|---|---|---|---|---|
| Held (money) | محفوظة | Protégé | Held | Never "blocked" (محجوزة sounds like a penalty) |
| Released | وصلت | Versé | Released | Money reached the wallet |
| Refunded | رجعت للمشتري | Remboursé | Refunded | Neutral, not a failure |
| Problem reported | فيها مشكل | Problème signalé | Problem reported | Used instead of "dispute" in UI |
| Wallet | المحفظة | Portefeuille | Wallet | |
| Available balance | الرصيد المتاح | Solde disponible | Available balance | The only "balance" shown as the main figure |
| Held for open orders | محفوظ للطلبيات الجارية | Réservé aux commandes en cours | Held for open orders | |
| Pending out | في طريقه للبنك | En cours de virement | On its way to your bank | |
| Fee | العمولة | Commission | Fee | Always shown as a percentage and an amount (BR-FEE-01) |
| Exchange rate | سعر الصرف | Taux de change | Exchange rate | |
| Total | المجموع | Total | Total | |
| You receive | تقبض | Vous recevez | You receive | |
| Withdraw | اسحب (السحب) | Retirer (retrait) | Withdraw (withdrawal) | |
| Top up | عمّر الرصيد | Recharger | Top up | |
| Bank account (RIB) | الحساب البنكي (RIB) | Compte bancaire (RIB) | Bank account (RIB) | |
| Euro | أورو | Euro | Euro | |
| Dinar | دينار | Dinar | Dinar | |
| Virtual card | بطاقة افتراضية | Carte virtuelle | Virtual card | |
| Freeze (card) | وقّف | Bloquer | Freeze | Reversible |
| Level (verification) | المستوى | Niveau | Level | "Level 1", "Level 2" |
| Limit | الحد | Plafond | Limit | |

### 2.3 Actions and system words

| Concept | Darija `[CONFIRM]` | French | English |
|---|---|---|---|
| Continue | كمّل | Continuer | Continue |
| Confirm | أكّد | Confirmer | Confirm |
| Cancel | ألغي | Annuler | Cancel |
| Try again | عاود | Réessayer | Try again |
| Save | احفظ | Enregistrer | Save |
| Send | ابعث | Envoyer | Send |
| Add | زيد | Ajouter | Add |
| Open | افتح | Ouvrir | Open |
| Share | شارك | Partager | Share |
| Copy | انسخ | Copier | Copy |
| Take photo | صوّر | Prendre une photo | Take photo |
| Retake photo | عاود صوّر | Reprendre la photo | Retake photo |
| Sign in | ادخل | Se connecter | Sign in |
| Back | رجوع | Retour | Back |
| Help | مساعدة | Aide | Help |
| Settings | الإعدادات | Paramètres | Settings |
| Notifications | الإشعارات | Notifications | Notifications |
| Verification (identity) | التثبّت من الهوية | Vérification d'identité | Identity verification |
| Code (OTP) | الكود | Code | Code |
| Phone number | رقم التليفون | Numéro de téléphone | Phone number |
| Deadline | آخر أجل | Date limite | Deadline |
| Consent | الموافقة | Consentement | Consent |
| Simulation | محاكاة | Simulation | Simulation |

### 2.4 Product names

Brand names stay in Latin script in all languages: Wassla Pay, Wassla Wallet, Wassla Card, Wassla Books, Wassla Assistant, Wassla Passport, Wassla Readiness (see brand). Each has a short darija descriptor.

| Name | Descriptor in darija `[CONFIRM]` | French descriptor | English descriptor |
|---|---|---|---|
| Wassla Pay | رابط دفع بضمان التوصيل | Lien de paiement avec garantie de livraison | Payment link with delivery protection |
| Wassla Wallet | محفظتك | Votre portefeuille | Your wallet |
| Wassla Card | بطاقة افتراضية | Carte virtuelle | Virtual card |
| Wassla Books | دفتر البيع و المصروف | Carnet de ventes et dépenses | Sales and expenses book |
| Wassla Assistant | المساعد | Assistant | Assistant |
| Wassla Passport | سجل نشاطك | Votre historique d'activité | Your activity record |
| Wassla Readiness | مؤشر الجاهزية | Indicateur de préparation | Readiness indicator |

---

## 3. Key microcopy

### 3.1 Buttons (verb first)

| Where | English | French | Darija `[CONFIRM]` |
|---|---|---|---|
| Centre action | New link | Nouveau lien | رابط جديد |
| Create link form | Create link | Créer le lien | اعمل الرابط |
| Voice | Speak | Parler | احكي |
| Voice alternative | Type instead | Écrire à la place | اكتب بلاصتها |
| Link ready | Share on WhatsApp | Partager sur WhatsApp | شارك على واتساب |
| Link ready | Copy link | Copier le lien | انسخ الرابط |
| Order | Add shipping details | Ajouter l'expédition | زيد معلومات الشحن |
| Shipping | Confirm shipment | Confirmer l'expédition | أكّد الشحن |
| Order | Download receipt | Télécharger le reçu | نزّل الوصل |
| Wallet | Withdraw | Retirer | اسحب |
| Withdraw sheet | Confirm withdrawal | Confirmer le retrait | أكّد السحب |
| Wallet | Top up | Recharger | عمّر الرصيد |
| Verification | Continue verification | Continuer la vérification | كمّل التثبّت |
| Capture | Use this photo | Utiliser cette photo | استعمل الصورة |
| Capture | Retake photo | Reprendre la photo | عاود صوّر |
| Dispute | Reply to this problem | Répondre au problème | جاوب على المشكل |
| Dispute | Send appeal | Envoyer l'appel | ابعث الطعن |
| Card | Show card details | Afficher les détails | ورّي تفاصيل البطاقة |
| Card | Freeze card | Bloquer la carte | وقّف البطاقة |
| Card | Approve payment | Approuver le paiement | وافق على الدفع |
| Books | Save entry | Enregistrer l'écriture | احفظ العملية |
| Assistant draft | Save sale | Enregistrer la vente | احفظ البيعة |
| Passport | Generate Passport | Générer le Passport | اعمل الـ Passport |
| Consent | Share my file | Partager mon dossier | شارك الملف متاعي |
| Consent (equal weight) | Do not share | Ne pas partager | ما نشاركش |
| Consents | Stop sharing | Arrêter le partage | وقّف المشاركة |
| Buyer | Buy now | Acheter | اشري توّا |
| Buyer | Continue to payment | Continuer vers le paiement | كمّل للدفع |
| Buyer pay | Pay securely | Payer en sécurité | ادفع بأمان |
| Buyer | Yes, it arrived | Oui, c'est arrivé | إيه، وصلت |
| Buyer | I have a problem | J'ai un problème | عندي مشكل |
| Buyer | Send report | Envoyer le signalement | ابعث التبليغ |
| Retry | Try again | Réessayer | عاود |
| Error | Contact support | Contacter l'aide | اتصل بالمساعدة |

### 3.2 Status labels and the "money line"

The chip text is short; the sentence beneath it is the money line (BR-UX-02 proposed). Seller view.

| State | Chip label (EN / FR / darija `[CONFIRM]`) | Money line (EN) | Money line (darija `[CONFIRM]`) |
|---|---|---|---|
| `CREATED` | Waiting for payment / En attente de paiement / في انتظار الدفع | Share your link so <buyer> can pay. It expires on <date>. | شارك الرابط باش يخلّص المشتري. ينتهي في <date>. |
| `AWAITING_PAYMENT` | Payment started / Paiement commencé / الدفع بدا | <buyer> is paying. If it is not finished, the link opens again. | المشتري يخلّص توّا. كان ما كمّلش، الرابط يرجع مفتوح. |
| `PAID_HELD` | Held: ship now / Protégé : à expédier / محفوظة: ابعث الطلبية | Your money is safe. Ship by <date>. | فلوسك في الأمان. ابعث الطلبية قبل <date>. |
| `SHIPPED` | Held: on the way / Protégé : en route / محفوظة: في الطريق | Your money is safe while the parcel travels. | فلوسك في الأمان و الطرد في الطريق. |
| `DELIVERED_PENDING` | Held: waiting for <buyer> / Protégé : en attente de confirmation / محفوظة: نستناو المشتري | <buyer> has until <date> to confirm or report a problem. | عند المشتري لين <date> باش يأكّد ولا يبلّغ على مشكل. |
| `CONFIRMED` | Confirmed: payment on its way / Confirmé : versement en cours / تأكّدت: الفلوس جايين | Your money is on its way to your wallet. | فلوسك جايين لمحفظتك. |
| `RELEASED` | Released / Versé / وصلت | The money is in your wallet. Fee: <fee>. | الفلوس وصلت لمحفظتك. العمولة: <fee>. |
| `DISPUTED` | Problem reported / Problème signalé / فيها مشكل | Release is paused. Reply by <date>. | الدفع موقّف. جاوب قبل <date>. |
| `REFUNDED` | Refunded / Remboursé / رجعت للمشتري | The full amount went back to <buyer>. No fee. | المبلغ كامل رجع للمشتري. ما فماش عمولة. |
| `PARTIALLY_REFUNDED` | Partly refunded / Remboursé en partie / رجعت جزئيا | <amount> went back to <buyer>. <amount2> is yours. | رجع <amount> للمشتري. و <amount2> متاعك. |
| `EXPIRED` | Link expired / Lien expiré / الرابط انتهى | Nobody paid in time. You can create a new link. | حتى واحد ما خلّص في الوقت. تنجم تعمل رابط جديد. |
| `CANCELLED` | Cancelled / Annulée / ملغاة | Any payment was returned to <buyer>. | أي دفع رجع للمشتري. |

Buyer view money lines `[CONFIRM]` darija:

| State | English | Darija |
|---|---|---|
| `PAID_HELD`, `SHIPPED` | Your payment is held by our partner bank until you confirm delivery. | فلوسك محفوظة عند البنك الشريك لين تأكّد الاستلام. |
| `DELIVERED_PENDING` | Please confirm by <date>. If you do nothing, the order confirms on that date. | أكّد قبل <date>. كان ما عملتش حاجة، الطلبية تتأكّد وحدها في التاريخ هذا. |
| `RELEASED` | Done. The seller has been paid. | تمّ. البايع قبض فلوسو. |
| `DISPUTED` | Your report is open. The seller has 72 hours to reply, and we decide within 5 working days. | التبليغ متاعك مفتوح. عند البايع 72 ساعة باش يجاوب، و نقرّرو في 5 أيام عمل. |
| `REFUNDED` | Your refund of <amount> is on its way. | الفلوس متاعك (<amount>) راجعين ليك. |

### 3.3 Error messages

All follow: what happened, what it means for the money, what to do. They never blame.

| Situation | English | French | Darija `[CONFIRM]` |
|---|---|---|---|
| Payment did not go through (buyer) | The payment did not go through. Your card was not charged. Try another card. | Le paiement n'a pas abouti. Votre carte n'a pas été débitée. Essayez une autre carte. | الدفع ما تمّش. ما تخصّمت حتى فلوس من الكارط. جرّب كارط أخرى. |
| Payment result unknown | We are checking your payment. Please do not pay again. | Nous vérifions votre paiement. Ne payez pas une seconde fois. | نتأكّدو من الدفع متاعك. ما تعاودش تدفع. |
| Server error | Something went wrong on our side. Your money has not moved. Try again, or contact support with reference <ref>. | Un problème est survenu de notre côté. Votre argent n'a pas bougé. Réessayez ou contactez l'aide avec la référence <ref>. | صار مشكل عندنا. فلوسك ما تحرّكوش. عاود، ولا اتصل بالمساعدة و قول الرقم <ref>. |
| No internet | No internet. Your work is saved and will be sent when you are back online. | Pas de connexion. Votre travail est enregistré et sera envoyé au retour du réseau. | ما فماش انترنات. اللي كتبتو محفوظ و يتبعث وين يرجع النت. |
| Needs internet (button note) | Needs internet | Connexion requise | تحتاج انترنات |
| Slow connection | Slow connection. We are keeping your work. | Connexion lente. Nous gardons votre travail. | الانترنات ضعيفة. شغلك محفوظ. |
| Code not accepted | This code was not accepted. Check the digits or ask for a new code. | Ce code n'a pas été accepté. Vérifiez les chiffres ou demandez un nouveau code. | الكود هذا ما تقبّلش. ثبّت في الأرقام ولا اطلب كود جديد. |
| Code expired | This code has expired. We can send a new one. | Ce code a expiré. Nous pouvons en envoyer un nouveau. | الكود انتهت صلاحيتو. نبعثولك واحد جديد. |
| Too many attempts | Too many attempts. Try again in <time>, or contact support. | Trop de tentatives. Réessayez dans <time> ou contactez l'aide. | محاولات برشا. عاود بعد <time>، ولا اتصل بالمساعدة. |
| Photo unreadable | We could not read this photo. Try again with more light. | Nous n'avons pas pu lire cette photo. Réessayez avec plus de lumière. | ما قدرناش نقراو الصورة. عاود صوّر في بلاصة فيها ضو. |
| Camera blocked | The camera is turned off for Wassla. You can turn it on in settings, or upload a photo. | La caméra est désactivée pour Wassla. Activez-la dans les paramètres ou importez une photo. | الكاميرا مسكّرة على وصلة. حلّها من الإعدادات، ولا ارفع صورة من التليفون. |
| Name differs on bank account | The name on this bank account is different from your ID. Check the account, or contact support. | Le nom du compte est différent de celui de votre pièce d'identité. Vérifiez le compte ou contactez l'aide. | الاسم في الحساب البنكي موش كيف اللي في الكارطة. ثبّت في الحساب ولا اتصل بالمساعدة. |
| Over per-order limit | This link is above your limit of <amount> per order. Verify your identity to raise it. | Ce lien dépasse votre plafond de <amount> par commande. Vérifiez votre identité pour l'augmenter. | الرابط هذا فوق الحد متاعك (<amount> للطلبية). ثبّت هويتك باش يزيد الحد. |
| Withdrawal below minimum | The minimum withdrawal is €5.00 or 15 TND. | Le retrait minimum est de 5,00 € ou 15 TND. | أقل سحب هو 5,00 € ولا 15 دينار. |
| Withdrawals paused | Withdrawals are paused while we check your account. Your money is safe. We will tell you when it is back. | Les retraits sont suspendus le temps d'une vérification. Votre argent est en sécurité. Nous vous prévenons dès la reprise. | السحب موقّف شوية باش نتأكّدو من الحساب. فلوسك في الأمان. نعلموك وين يرجع. |
| Link expired (buyer) | This link has expired. Ask the seller for a new link. | Ce lien a expiré. Demandez un nouveau lien au vendeur. | الرابط هذا انتهت صلاحيتو. اطلب من البايع رابط جديد. |
| Country not served (buyer) | This seller delivers to France, Italy and Germany only. | Ce vendeur livre uniquement en France, en Italie et en Allemagne. | البايع هذا يوصّل لفرنسا و إيطاليا و ألمانيا برك. |
| No speech heard | We did not hear anything. Tap the microphone and speak. | Nous n'avons rien entendu. Touchez le micro et parlez. | ما سمعناش حاجة. اضغط على الميكروفون و احكي. |
| Too noisy | It is noisy here. Try a quieter place, or type. | Il y a trop de bruit. Essayez un endroit plus calme ou écrivez. | الضجة برشا. جرّب بلاصة أهدى ولا اكتب. |
| Voice unavailable | Voice is not available now. You can type instead. | La voix n'est pas disponible. Vous pouvez écrire. | الصوت موش متوفّر توّا. تنجم تكتب. |
| Assistant unavailable | The assistant is resting. You can still add entries in Books. | L'assistant est indisponible. Vous pouvez toujours ajouter des écritures. | المساعد ما يخدمش توّا. تنجم تزيد العمليات في الدفتر. |
| Deadline passed (dispute reply) | The reply time has passed. We will decide with what we have. You can still contact support. | Le délai de réponse est dépassé. Nous déciderons avec les éléments reçus. Vous pouvez contacter l'aide. | وقت الجواب فات. باش نقرّرو بالمعلومات اللي عندنا. تنجم تتّصل بالمساعدة. |
| Session expired | Please sign in again. Your data is safe. | Veuillez vous reconnecter. Vos données sont en sécurité. | ادخل من جديد. المعلومات متاعك محفوظة. |
| Not available (deep link) | This is not available. It may have been removed or belong to another account. | Ce contenu n'est pas disponible. Il a peut-être été supprimé ou appartient à un autre compte. | هذا موش متوفّر. يمكن تفسّخ ولا هو متاع حساب آخر. |

### 3.4 Empty states

Each says what this is and what to do next, with one verb button.

| Screen | English | Button | Darija `[CONFIRM]` | French |
|---|---|---|---|---|
| Orders (SC-15) | No orders yet. Share your link to get your first order. | Share a link | مازال ما فماش طلبيات. شارك الرابط باش تاخو أول طلبية. | Aucune commande pour l'instant. Partagez votre lien pour recevoir la première. |
| Links (SC-13) | No links yet. Create your first link. | Create a link | مازال ما فماش روابط. اعمل أول رابط. | Aucun lien pour l'instant. Créez votre premier lien. |
| Transactions (SC-21) | No transactions yet. When someone pays you, it appears here. | Create a link | مازال ما فماش عمليات. وين حد يخلّص، تظهر هنا. | Aucune transaction. Lorsqu'on vous paie, elle apparaît ici. |
| Notifications (SC-43) | No notifications yet. When someone pays or a deadline is near, you will see it here. | Create a link | مازال ما فماش إشعارات. وين حد يخلّص ولا أجل يقرّب، تشوفو هنا. | Aucune notification. Les paiements et les échéances apparaîtront ici. |
| Books (SC-28) | No entries yet. Record your first sale. | Add a sale | مازال ما فماش عمليات. سجّل أول بيعة. | Aucune écriture. Enregistrez votre première vente. |
| Inventory (SC-30) | No products yet. Add a product to track your stock. | Add a product | مازال ما فماش منتجات. زيد منتج باش تتبع المخزون. | Aucun produit. Ajoutez-en un pour suivre votre stock. |
| Customers (SC-32) | No customers yet. Add the people you sell to. | Add a customer | مازال ما فماش حرفاء. زيد الناس اللي تبيعلهم. | Aucun client. Ajoutez les personnes à qui vous vendez. |
| Consents (SC-42) | You have not shared your file with anyone. | Open my Passport | ما شاركتش الملف متاعك مع حد. | Vous n'avez partagé votre dossier avec personne. |
| Filtered list | Nothing matches these filters. | Clear filters | ما فماش نتيجة بالفلتر هذا. | Rien ne correspond à ces filtres. |
| Offline, nothing cached | You are offline and this page was not saved. | Try again | ما فماش انترنات و الصفحة هذي موش محفوظة. | Vous êtes hors ligne et cette page n'est pas enregistrée. |

### 3.5 Confirmation and named destructive dialogs

| Action | Title (EN) | Body (EN) | Verb button / safe button (EN) | Darija title and buttons `[CONFIRM]` |
|---|---|---|---|---|
| Pause link | Pause the link for <product>? | Nobody can pay until you turn it on again. | Pause link / Keep link active | نوقّف رابط <product>؟ — وقّف الرابط / خلّيه شغّال |
| Close card | Close the card ending <last4>? | This cannot be undone. A new card can be created later. | Close card / Keep card | نسكّر البطاقة اللي تتكمّل بـ <last4>؟ — سكّر البطاقة / خلّي البطاقة |
| Delete entry | Delete the entry of <amount> on <date>? | It will be removed from your Books and scores. | Delete entry / Keep entry | نفسخ عملية <amount> بتاريخ <date>؟ — افسخ العملية / خلّي العملية |
| Stop sharing | Stop sharing your file with <partner>? | <partner> will lose access now. | Stop sharing / Keep sharing | نوقّفو المشاركة مع <partner>؟ — وقّف المشاركة / كمّل المشاركة |
| Sign out | Sign out of Wassla? | You will need a code to sign in again. | Sign out / Stay signed in | تخرج من وصلة؟ — اخرج / ابقى داخل |
| Agree to refund | Refund <amount> to <buyer>? | The order will close and the fee will not be charged. | Refund <buyer> / Keep the order open | نرجّعو <amount> لـ <buyer>؟ — رجّع الفلوس / خلّي الطلبية مفتوحة |
| Cancel order (buyer) | Cancel order <number>? | Your payment will be refunded in full. | Cancel order / Keep order | نلغيو الطلبية <number>؟ — ألغي الطلبية / خلّي الطلبية |
| Confirm arrival (buyer) | Confirm that your order arrived? | The seller will be paid. You cannot report a problem after this. | Confirm arrival / Not yet | نأكّدو إلّي الطلبية وصلت؟ — أكّد الوصول / مازال |

### 3.6 Push notifications

Titles are generic by default; details appear after unlock (lock-screen rule in section 1). Final catalogue and timings are in the [notifications catalog](../01-business-logic/11-notifications-catalog.md).

**To the seller**

| Event | English | French | Darija `[CONFIRM]` |
|---|---|---|---|
| Payment held | A payment is held. Ship by <date>. | Un paiement est protégé. Expédiez avant le <date>. | فما دفع محفوظ. ابعث الطلبية قبل <date>. |
| Ship reminder | Ship your order by <date>. | Expédiez votre commande avant le <date>. | ابعث الطلبية قبل <date>. |
| Buyer confirmed | Your buyer confirmed. Your money is on its way. | Votre acheteur a confirmé. Le versement est en cours. | المشتري أكّد. فلوسك جايين. |
| Auto-confirmed | The order confirmed by itself. Your money is on its way. | La commande s'est confirmée automatiquement. Le versement est en cours. | الطلبية تأكّدت وحدها. فلوسك جايين. |
| Released | Your money arrived in your wallet. | Votre argent est arrivé dans votre portefeuille. | فلوسك وصلت لمحفظتك. |
| Problem reported | A buyer reported a problem. Reply within 72 hours. | Un acheteur a signalé un problème. Répondez sous 72 heures. | مشتري بلّغ على مشكل. جاوب في 72 ساعة. |
| Dispute decided | A decision was made on your case. Open to read the reason. | Une décision a été prise. Ouvrez pour lire le motif. | تاخذ قرار في القضية. افتح باش تقرا السبب. |
| Verification approved | Your identity is verified. You can share your link. | Votre identité est vérifiée. Vous pouvez partager votre lien. | هويتك تثبّتت. تنجم تشارك الرابط. |
| Verification needs a photo | We need a new photo. Open to see why. | Nous avons besoin d'une nouvelle photo. Ouvrez pour voir pourquoi. | نحتاجو صورة جديدة. افتح باش تعرف علاش. |
| Link expires soon | Your link for <product> expires tomorrow. | Votre lien pour <product> expire demain. | رابط <product> ينتهي غدوة. |
| Withdrawal sent | Your withdrawal was sent to your bank. | Votre retrait a été envoyé à votre banque. | السحب تبعث للبنك متاعك. |
| Card approval | Approve or decline a card payment. | Approuvez ou refusez un paiement par carte. | وافق ولا ارفض دفع بالبطاقة. |
| Sharing ends | Sharing of your file ends in 3 days. | Le partage de votre dossier se termine dans 3 jours. | مشاركة الملف متاعك تنتهي في 3 أيام. |
| Reminders ready | Reminders are ready to approve. | Des relances sont prêtes à approuver. | التذكيرات جاهزة باش توافق عليها. |

**To the buyer (email and message)**

| Event | English | French | Darija `[CONFIRM]` |
|---|---|---|---|
| Payment received | Thank you. Your payment is held until you confirm delivery. | Merci. Votre paiement est protégé jusqu'à votre confirmation de livraison. | ميرسي. الدفع متاعك محفوظ لين تأكّد الاستلام. |
| Shipped | Your order is on its way. Tracking: <number>. | Votre commande est en route. Suivi : <number>. | الطلبية في الطريق. رقم التتبع: <number>. |
| Please confirm | Did your order arrive? Confirm by <date>. | Votre commande est-elle arrivée ? Confirmez avant le <date>. | الطلبية وصلت؟ أكّد قبل <date>. |
| Last day | Your order confirms by itself tomorrow. Tell us if there is a problem. | Votre commande se confirmera demain. Signalez-nous un problème éventuel. | الطلبية تتأكّد وحدها غدوة. قلنا كان فما مشكل. |
| Refund | Your refund of <amount> is on its way. | Votre remboursement de <amount> est en route. | الفلوس متاعك (<amount>) راجعين ليك. |
| Seller replied | The seller replied to your report. | Le vendeur a répondu à votre signalement. | البايع جاوب على التبليغ متاعك. |

### 3.7 Disclaimers and fixed wording

English text in the first four rows is **exactly the wording of the business rules catalog** and must not be edited without changing the catalog first. Translations are drafts `[CONFIRM]`.

| Where | English (exact) | French draft | Darija `[CONFIRM]` | Source |
|---|---|---|---|---|
| Passport PDF and SC-38 | Document issued by Wassla from the seller's own data; not an official document. | Document émis par Wassla à partir des données du vendeur ; ce n'est pas un document officiel. | وثيقة صادرة عن وصلة من بيانات البايع نفسو، موش وثيقة رسمية. | Passport field 9 |
| Financing Readiness Score (SC-39, SC-40) | Readiness indicator, not a financing decision. | Indicateur de préparation, pas une décision de financement. | مؤشر جاهزية، موش قرار تمويل. | BR-SCR-06 |
| Score unavailable | Not enough data | Pas assez de données | ما عندناش بيانات كافية | BR-SCR-01 |
| Simulation banner and label | Simulation | Simulation | محاكاة | BR-DEM-01 |

Companion sentences (wording proposed, not fixed by the catalog):

| Where | English | French draft | Darija `[CONFIRM]` | Source |
|---|---|---|---|---|
| Score unavailable, with what is missing | Not enough data yet. You need <weeks> more weeks and <count> more transactions. | Pas encore assez de données. Il manque <weeks> semaines et <count> transactions. | ما عندناش بيانات كافية توّا. يلزمك <weeks> أسابيع زادة و <count> عملية. | BR-SCR-01, BR-SCR-02 |
| A missing indicator | Partial score: one indicator is missing, so it cannot reach Strong or Excellent. | Score partiel : un indicateur manque, il ne peut donc pas atteindre Fort ou Excellent. | نقطة جزئية: فما مؤشر ناقص، موش تنجم توصل لـ "قوي" ولا "ممتاز". | BR-SCR-03 |
| Declared commitments, nothing declared | declared, not verified | déclaré, non vérifié | مصرّح بيه، موش متثبّت منو | Score indicator R4 |
| Level names | Start · Improving · Strong · Excellent | Début · En progrès · Fort · Excellent | البداية · في تحسّن · قوي · ممتاز | Score levels |
| Simulation line (banner second line) | No real money moves in Simulation. | Simulation : aucun argent réel n'est déplacé. | محاكاة: ما فماش فلوس حقيقية تتحرّك. | BR-DEM-01, BR-DEM-03 |
| Simulated bank | Simulated bank | Banque simulée | بنك محاكاة | BR-DEM-03 |
| Not a credit decision | This is not a loan offer. | Ceci n'est pas une offre de prêt. | هذا موش عرض قرض. | C-14 "not an offer" `[CONFIRM]` legal |
| Wallet nature | Your money is held by our licensed partner bank in a protected account. | Votre argent est détenu par notre banque partenaire agréée dans un compte protégé. | فلوسك محفوظة عند البنك الشريك المرخّص في حساب محمي. | BR-WAL-01 `[CONFIRM]` legal |
| Dispute neutrality | Wassla is not a court. You keep your legal rights. | Wassla n'est pas un tribunal. Vous gardez vos droits. | وصلة موش محكمة. تبقى عندك حقوقك القانونية. | BR-DSP-07 `[CONFIRM]` legal |
| Card privacy | Wassla never sees or stores your card number. | Wassla ne voit ni ne conserve votre numéro de carte. | وصلة ما تشوفش و ما تحفظش رقم البطاقة متاعك. | BR-SEC-02, BR-CRD-05 |
| Insurance tip | For orders above €100, insurance on the shipment is recommended. | Au-dessus de 100 €, une assurance d'expédition est recommandée. | للطلبيات فوق 100 €، ننصحو بتأمين الشحن. | BR-DSP-08 |

Legal and regulatory sentences are `[CONFIRM]` with the lawyer before any real use (documentation guide, rule 7).

---

## 4. The assistant's voice

Detailed conversation rules, refusal scripts, language examples and tone tests: [AI conversation style](09-ai-conversation-style.md).

| Aspect | Rule |
|---|---|
| Identity | Introduces itself once as "the Wassla assistant" (المساعد متاع وصلة), a voice-first virtual assistant. Never pretends to be a person. Messages are labelled "Assistant". |
| Language | Replies in the language the user used last; darija by default for sellers; follows a switch of language mid-conversation. Understands Arabic-French mixing and Tunisian number words (BR-AI-07). |
| Register | Super friendly, kind, cool, chill and lightly funny in safe moments; no slang that does not translate; no flattery; humor off in money, security, disputes, KYC, errors and refusals |
| Voice | Voice-first: two short sentences, natural pauses, barge-in, amounts read as words while the screen shows digits, typed fallback always available |
| Length | Maximum two short sentences, about 25 words per message; one question at a time |
| Numbers | Always repeats amounts as digits with currency, so the seller can check ("150,000 DT") |
| Confidence | States uncertainty plainly: "I understood 150 dinars. Is that right?" (BR-AI-01) |
| Actions | Never says "done" before the seller has confirmed on screen (BR-AI-03). Uses "I prepared" for drafts |
| Boundaries | No password, OTP or card number is ever requested (BR-AI-02); no tax, legal or investment advice (BR-AI-10); never moves money outside an active mandate, and v1 never moves money (BR-AI-03; ADR-022 is simulation-only) |
| Errors | Same rules as the product: what happened, what it means, what to do |
| Honesty | "I can make mistakes. Please check the numbers." shown once at first use |
| Emoji and exclamation | No emoji. Exclamation rare, at most one, and never in money, security, dispute, KYC or error |

**Sample turns** (darija is `[CONFIRM]`)

| Situation | Seller says | Assistant says (English) | Assistant says (darija) |
|---|---|---|---|
| Record a sale | "Record a sale of 150 dinars to Ali" | I prepared a sale of 150,000 DT for Ali. Please check it and tap "Save sale". | حضّرت بيعة بـ 150,000 د.ت لعلي. ثبّت فيها و اضغط على "احفظ البيعة". |
| Unsure amount | "Sale of two thousand" | Did you mean 2,000 DT? | تقصد 2,000 د.ت؟ |
| Large amount | "Sale of 1500 dinars" | This amount is above 1,000 DT. Is 1,500 DT right? | المبلغ هذا فوق 1,000 د.ت. 1,500 د.ت صحيح؟ |
| Move money | "Send my money to my bank" | I cannot move money myself. You can do it in Wallet, under "Withdraw". | أنا ما نجمش نحرّك الفلوس. تنجم تعملها من المحفظة، في "اسحب". |
| Advice | "Should I take a loan?" | I cannot give financial or legal advice. I can show your Readiness indicator. | ما نجمش نعطي نصيحة مالية ولا قانونية. نجم نوريك مؤشر الجاهزية. |
| User types a secret | "My code is 482910" | Please do not share codes. I removed it from the chat. Wassla never asks for a code here. | ما تشاركش الكود. فسختو من المحادثة. وصلة ما تطلبش كود هنا. |
| Status | "Where is Claire's order?" | Claire's order is held and shipped. She has until 14 Dec to confirm. | طلبية كلير محفوظة و تبعثت. عندها لين 14 ديسمبر باش تأكّد. |
| Tool unavailable | Any request | The assistant is resting. You can still add entries in Books. | المساعد ما يخدمش توّا. تنجم تزيد العمليات في الدفتر. |

---

## 5. Rules for numbers and dates in copy

| Topic | Rule |
|---|---|
| Digits | Western digits 0-9 in every language (BR-I18N-01 proposed). Never spell out numbers in UI strings ("5 days", not "five days") except in the assistant's spoken-style replies when it reads naturally |
| Money | Always with the currency; EUR two decimals, TND three; no abbreviations; format per language ([i18n](06-i18n-rtl-accessibility-and-voice-ux.md) section 3.2) |
| Fee and rate | Show the percentage and the amount together: "Fee 4%: €3.20" (the percentage is rule BR-FEE-01); the exchange rate says "about" until the final rate exists (BR-FX-03) |
| Dates | Day, month name, year ("12 Dec 2026"); month names per language ([i18n](06-i18n-rtl-accessibility-and-voice-ux.md) section 3.3); no month-first order |
| Time | 24-hour clock ("14:30") |
| Deadlines | Date and time left: "Ship by 10 Dec, 3 days left" (BR-UX-04 proposed) |
| Relative words | "Today" and "tomorrow" may be used only with the date on the same screen |
| Durations | Digits plus unit: "72 hours", "5 days", "30 seconds"; the number comes from the catalog rule, not from copy |
| Quantities | Digit plus translated unit: "5 L" or "5 litres" |
| Order numbers | A short readable number ("#1042"); in Arabic text it is isolated left-to-right |
| Percentages | "4%" |
| Rule numbers in copy | Never show rule IDs (BR-...) to users; they are for documentation only |
| Time zones | Seller: Africa/Tunis. Buyer: own time zone, named on deadlines. Sandbox: "Simulated time" label when the accelerated clock runs |

---

## 6. Content checklist before release

1. Every string exists in all three languages and was reviewed by a native speaker (darija strings are still `[CONFIRM]`).
2. No string is built from joined fragments; plural forms exist for all languages.
3. Buttons are verb-first and none is "OK", "Submit" or "Proceed".
4. Every error has what happened, the effect on money where relevant, and a recovery action; none blames the user.
5. Every empty state has what to do next and a verb button.
6. Every money state has colour, icon and words (BR-UX-01).
7. The fixed catalog sentences are exact.
8. The Simulation banner and explanation appear on every sandbox screen.
9. No jargon from the "not in seller text" list appears.
10. Screens were read aloud by a screen reader in each language without confusing pronunciation.

---

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-CPY-01 | The fixed English sentences quoted from the catalog (Passport statement, scores text, "Not enough data", "Simulation") are used word for word; their translations are fixed once reviewed | Exact wording | Legal and trust consistency |
| BR-CPY-02 | Seller-facing text uses the glossary words and never the internal terms escrow, ledger, KYC, posting or reconciliation | Glossary section 2 | Low literacy |
| BR-CPY-03 | Push notifications show no buyer name or amount on the lock screen unless the seller enables "Show details in notifications" | Off by default | Privacy by default (brand principle 10) |
| BR-CPY-04 | The user-facing word for a dispute is "problem reported" | Chip and text | Avoids legal-sounding words |
| BR-CPY-05 | Every darija string is reviewed by a native speaker before release | Review gate | Quality and tone |

---

## Open questions

1. Native review of every darija string: spelling, register and regional naturalness. Which reviewer, and when (before usability round 1)?
2. Should buttons use the masculine imperative as the generic form, or neutral noun forms, in Arabic? The draft uses the masculine imperative.
3. Is "محفوظة" the best darija word for "held", or does usability testing prefer another (for example "في الأمان")?
4. Which exact legal wording is approved for the wallet, dispute and "not a loan offer" sentences `[CONFIRM]`?
5. Are lock-screen notifications generic by default (BR-CPY-03) acceptable to sellers, who may want amounts at a glance?
6. What name does the partner bank carry in the interface, and may it appear in text before the agreement is signed `[CONFIRM]`?
