/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { updateDynamicMetaTags, SEOProps } from '../utils/seo';

export default function SEO(props: SEOProps) {
  useEffect(() => {
    updateDynamicMetaTags(props);
  }, [
    props.title,
    props.description,
    props.keywords,
    props.image,
    props.url,
    props.type,
    props.language,
    props.category,
    props.categoryDef?.slug,
    props.categoryDef?.nameFa,
    props.categoryDef?.nameEn,
    props.product?.id,
    props.product?.nameFa,
    props.product?.nameEn,
    props.article?.slug,
    props.article?.title,
    props.breadcrumbs?.length,
    props.noIndex
  ]);

  return null; // Head elements are manipulated directly in document.head
}
