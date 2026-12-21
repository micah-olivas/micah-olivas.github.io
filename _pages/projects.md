---
layout: page
title: projects
permalink: /projects/
description: A growing collection of your cool projects.
nav: false
nav_order: 3
display_categories: [work, fun]
primary_category: work
horizontal: false
---

<!-- pages/projects.md -->
{% assign primary = page.primary_category | default: 'work' %}
{% assign all_sorted = site.projects | sort: "importance" %}
{% assign visible_projects = all_sorted | where: "category", primary %}
{% assign hidden_projects = all_sorted | where_exp: "p", "p.category != primary" %}

{% assign personal_ids = "" %}
{% for project in hidden_projects %}{% assign personal_ids = personal_ids | append: "personal-project-" | append: forloop.index | append: " " %}{% endfor %}

<div class="projects">
  <!-- Work + personal share one grid. Personal cards sit inline, hidden until
       the toggle (in its own row below) reveals them. -->
  {% if page.horizontal %}
  <div class="container">
    <div class="row row-cols-1 row-cols-md-2 personal-grid">
      {% for project in visible_projects %}
        {% include projects_horizontal.liquid %}
      {% endfor %}
      {% for project in hidden_projects %}
        {% capture pid %}personal-project-{{ forloop.index }}{% endcapture %}
        {% include projects_horizontal.liquid extra_class="js-personal" id=pid %}
      {% endfor %}
    </div>
  </div>
  {% else %}
  <div class="row row-cols-1 row-cols-md-3 personal-grid">
    {% for project in visible_projects %}
      {% include projects.liquid %}
    {% endfor %}
    {% for project in hidden_projects %}
      {% capture pid %}personal-project-{{ forloop.index }}{% endcapture %}
      {% include projects.liquid extra_class="js-personal" id=pid %}
    {% endfor %}
  </div>
  {% endif %}
  {% if hidden_projects.size > 0 %}
  <div class="projects-toggle-row">
    <button
      type="button"
      id="toggle-personal"
      class="projects-toggle"
      data-personal-toggle
      data-target=".projects .personal-grid"
      aria-expanded="false"
      aria-controls="{{ personal_ids | strip }}"
    >
      <span class="toggle-label" data-show="Show personal projects" data-hide="Hide personal projects">Show personal projects</span>
      <span class="toggle-count">{{ hidden_projects.size }}</span>
      <i class="fa-solid fa-chevron-down toggle-chevron" aria-hidden="true"></i>
    </button>
  </div>
  <script defer src="{{ '/assets/js/personal-toggle.js' | relative_url | bust_file_cache }}"></script>
  {% endif %}
</div>

<noscript>
  <style>
    /* Without JS there is no toggle, so just show everything, un-hidden. */
    .projects .js-personal {
      display: block !important;
      opacity: 1 !important;
      transform: none !important;
    }
    .projects .projects-toggle-row {
      display: none;
    }
  </style>
</noscript>
