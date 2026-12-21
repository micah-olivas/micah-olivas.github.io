---
layout: page
permalink: /publications/
title: publications
nav: true
nav_order: 2
---

<!-- _pages/publications.md -->

<p class="pub-scholar-pointer">
  Publications are listed in reverse chronological order. For an up-to-date list, see
  <a href="https://scholar.google.com/citations?user={{ site.data.socials.scholar_userid }}" target="_blank" rel="noopener">Google Scholar</a>.
</p>

{% include bib_search.liquid %}

{% comment %} Only show the preprints section while there's a preprint to list
(e.g. once one is published as an @article, the heading goes too). {% endcomment %}
{% capture preprint_count %}{% bibliography_count -q @Preprint %}{% endcapture %}
{% assign preprint_count = preprint_count | strip | plus: 0 %}
{% if preprint_count > 0 %}

<h2 class="pub-section-heading">preprints</h2>

<div class="publications">
{% bibliography -q @Preprint %}
</div>
{% endif %}

{% comment %} The page title already says "publications"; only label this
section when there's a preprints section above it to tell apart. {% endcomment %}
{% if preprint_count > 0 %}
<h2 class="pub-section-heading">publications</h2>
{% endif %}

<div class="publications">
{% bibliography -q @article || @inproceedings || @incollection || @book || @phdthesis || @mastersthesis %}
</div>
