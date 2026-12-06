/**
 * Copy for photo uploads, shared by every screen that attaches a photo. Merged into
 * `messages.ts`. French is a draft for native review and every darija (ar-TN) string is [CONFIRM].
 */
export const uploadEn = {
  'upload.action.take': 'Take photo',
  'upload.action.gallery': 'Upload from gallery',
  'upload.action.retake': 'Retake photo',
  'upload.action.remove': 'Remove photo',
  'upload.status.uploading': 'Uploading the photo…',
  'upload.status.done': 'Photo added',
  'upload.unavailable': 'Adding a photo is not available on this device yet.',
  'upload.error.type':
    'This file is not a photo we can use. Choose a JPEG, PNG, WebP or HEIC photo.',
  'upload.error.size': 'This photo is too big. Choose one under 5 MB.',
  'upload.error.generic': 'The photo was not uploaded. Nothing was sent. Try again.',
  'upload.error.offline': 'No internet. The photo was not uploaded. Try again when you are online.',
};

export const uploadFr: Record<keyof typeof uploadEn, string> = {
  'upload.action.take': 'Prendre une photo',
  'upload.action.gallery': 'Choisir dans la galerie',
  'upload.action.retake': 'Reprendre la photo',
  'upload.action.remove': 'Retirer la photo',
  'upload.status.uploading': 'Envoi de la photo…',
  'upload.status.done': 'Photo ajoutée',
  'upload.unavailable': 'L’ajout de photo n’est pas encore disponible sur cet appareil.',
  'upload.error.type':
    'Ce fichier n’est pas une photo utilisable. Choisissez une photo JPEG, PNG, WebP ou HEIC.',
  'upload.error.size': 'Cette photo est trop lourde. Choisissez-en une de moins de 5 Mo.',
  'upload.error.generic': 'La photo n’a pas été envoyée. Rien n’a été transmis. Réessayez.',
  'upload.error.offline':
    'Pas d’internet. La photo n’a pas été envoyée. Réessayez une fois en ligne.',
};

/** [CONFIRM] every string below needs native review. */
export const uploadArTN: Record<keyof typeof uploadEn, string> = {
  'upload.action.take': 'صوّر',
  'upload.action.gallery': 'اختار من الصور',
  'upload.action.retake': 'عاود صوّر',
  'upload.action.remove': 'امسح الصورة',
  'upload.status.uploading': 'نبعثو في الصورة…',
  'upload.status.done': 'الصورة تزادت',
  'upload.unavailable': 'إضافة صورة مازالت ما تخدمش في الجهاز هذا.',
  'upload.error.type':
    'الملف هذا ماهوش صورة نجموا نستعملوها. اختار صورة JPEG ولا PNG ولا WebP ولا HEIC.',
  'upload.error.size': 'الصورة هذي كبيرة برشا. اختار وحدة أقل من 5 ميغا.',
  'upload.error.generic': 'الصورة ما تبعثتش. ما تبعث شي. عاود جرّب.',
  'upload.error.offline': 'ما فماش إنترنت. الصورة ما تبعثتش. عاود وين ترجع أونلاين.',
};
