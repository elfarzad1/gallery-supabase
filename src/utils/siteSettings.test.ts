import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_SETTINGS,
  mergeSiteSettings,
  resolveSiteLogo,
  sanitizeSafeAssetUrl,
  sanitizeSiteSettings,
} from './siteSettings';

test('mergeSiteSettings returns full default structure when given null or empty object', () => {
  const fromNull = mergeSiteSettings(null);
  assert.equal(fromNull.brand.nameFa, DEFAULT_SITE_SETTINGS.brand.nameFa);
  assert.equal(fromNull.about.capabilities.length, 3);
  assert.equal(fromNull.legal.terms.sections.length, DEFAULT_SITE_SETTINGS.legal.terms.sections.length);
  assert.equal(fromNull.contact.email, DEFAULT_SITE_SETTINGS.contact.email);
});

test('mergeSiteSettings merges partial updates without clobbering sibling sections', () => {
  const merged = mergeSiteSettings({
    brand: {
      logoUrl: '/media/admin-1/logo.webp',
      nameFa: 'نگارخانه مدرن',
    },
    contact: {
      email: 'desk@gallery.example',
      phones: '021-88990011',
    },
  });

  assert.equal(merged.brand.logoUrl, '/media/admin-1/logo.webp');
  assert.equal(merged.brand.nameFa, 'نگارخانه مدرن');
  assert.equal(merged.brand.wordmarkPrimary, DEFAULT_SITE_SETTINGS.brand.wordmarkPrimary);
  assert.equal(merged.contact.email, 'desk@gallery.example');
  assert.equal(merged.contact.phones, '021-88990011');
  assert.equal(merged.contact.addressFa, DEFAULT_SITE_SETTINGS.contact.addressFa);
  assert.equal(merged.about.headlineEn, DEFAULT_SITE_SETTINGS.about.headlineEn);
});

test('sanitizeSafeAssetUrl accepts internal media and strict HTTPS URLs, and rejects dangerous schemes', () => {
  assert.equal(sanitizeSafeAssetUrl('/media/user-1/brand_logo.png'), '/media/user-1/brand_logo.png');
  assert.equal(sanitizeSafeAssetUrl('https://cdn.example.com/logo.webp'), 'https://cdn.example.com/logo.webp');
  assert.equal(sanitizeSafeAssetUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeAssetUrl('vbscript:msgbox(1)'), '');
  assert.equal(sanitizeSafeAssetUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeSafeAssetUrl('blob:https://example.com/1234'), '');
  assert.equal(sanitizeSafeAssetUrl('http://insecure.example.com/logo.png'), '');
  assert.equal(sanitizeSafeAssetUrl('/media/../etc/passwd'), '');
});

test('resolveSiteLogo prefers sanitized custom logo and falls back cleanly', () => {
  const custom = mergeSiteSettings({ brand: { logoUrl: '/media/admin/custom.webp' } });
  assert.equal(resolveSiteLogo(custom, '/assets/default.jpg'), '/media/admin/custom.webp');

  const unsafe = {
    ...DEFAULT_SITE_SETTINGS,
    brand: { ...DEFAULT_SITE_SETTINGS.brand, logoUrl: 'javascript:alert(1)' },
  };
  assert.equal(resolveSiteLogo(unsafe, '/assets/default.jpg'), '/assets/default.jpg');
});

test('sanitizeSiteSettings strips scripts, inline handlers, and control characters while preserving multiline legal clauses', () => {
  const sanitized = sanitizeSiteSettings({
    about: {
      headlineFa: 'تیتر <script>alert(1)</script> گالری',
      storyFa: 'خط اول داستان\nخط دوم داستان',
    },
    contact: {
      email: '  curator@dotvisionx.ir  ',
    },
    legal: {
      terms: {
        sections: [
          {
            titleFa: 'بند اول قوانین',
            titleEn: 'Clause 1',
            paragraphsFa: ['متن بند اول\nادامه متن', 'پاراگراف دوم'],
            paragraphsEn: ['First clause text'],
          },
        ],
      },
    },
  });

  assert.equal(sanitized.about.headlineFa.includes('<script>'), false);
  assert.equal(sanitized.about.storyFa, 'خط اول داستان\nخط دوم داستان');
  assert.equal(sanitized.contact.email, 'curator@dotvisionx.ir');
  assert.equal(sanitized.legal.terms.sections.length, 1);
  assert.equal(sanitized.legal.terms.sections[0].paragraphsFa[0], 'متن بند اول\nادامه متن');
  assert.equal(sanitized.legal.privacy.sections.length, DEFAULT_SITE_SETTINGS.legal.privacy.sections.length);
});
