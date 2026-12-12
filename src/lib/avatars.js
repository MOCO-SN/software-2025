export const GENDER_AVATARS = {
  boy: '/assets/boy.gif',
  girl: '/assets/girl.gif',
};

export function normalizeGender(raw) {
  return String(raw || '').trim().toLowerCase() === 'girl' ? 'girl' : 'boy';
}

export function getAvatarByGender(genderOrProfile) {
  const raw =
    genderOrProfile && typeof genderOrProfile === 'object'
      ? genderOrProfile.gender
      : genderOrProfile;
  return normalizeGender(raw) === 'girl' ? GENDER_AVATARS.girl : GENDER_AVATARS.boy;
}
