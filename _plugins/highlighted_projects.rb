require "net/http"
require "json"
require "fileutils"
require "time"

# Populates site.data.highlighted_projects from the GitHub API at build time.
#
# Configure in _config.yml under `github_projects:` — `users` is the list of
# user/org logins to scan, `topic` is the GitHub topic that flags a repo as
# featured. Per-repo overrides (thumbnails, custom names, etc.) live in
# _data/project_overrides.yml, keyed by "owner/repo".
#
# Set GITHUB_TOKEN in the environment to lift the API rate limit from 60/hr to
# 5,000/hr. The deploy workflow already passes the Actions token.
module Jekyll
  class HighlightedProjectsGenerator < Generator
    safe false
    priority :high

    CACHE_DIR = ".cache".freeze
    CACHE_FILE = File.join(CACHE_DIR, "highlighted_projects.json").freeze
    CACHE_TTL_SECONDS = 60 * 60

    def generate(site)
      config = site.config["github_projects"] || {}
      users = Array(config["users"]).compact
      topic = (config["topic"] || "featured").to_s

      return if users.empty?

      overrides = site.data["project_overrides"] || {}

      repos = use_cache? ? load_cache : nil
      if repos.nil?
        repos = fetch_all_repos(users)
        write_cache(repos) unless production? || repos.empty?
      end

      # Rank featured repos by star count (most-starred first). Ties fall back
      # to most-recently-pushed so ordering stays deterministic across builds.
      featured = repos
        .select { |r| Array(r["topics"]).include?(topic) }
        .sort_by { |r| [-r["stargazers_count"].to_i, -parse_time(r["pushed_at"])] }

      # Never publish an empty projects section: failing here keeps the last
      # good deploy live, and the next push or daily build tries again.
      if featured.empty? && production?
        raise Jekyll::Errors::FatalException,
          "HighlightedProjects: no '#{topic}' repos found; refusing to deploy without projects"
      end

      site.data["highlighted_projects"] = featured.map do |r|
        slug = r["full_name"]
        ov = overrides[slug] || {}
        tags = Array(r["topics"]).reject { |t| t == topic || t == "personal" }
        # A repo is "personal" (non-work) if the override says so, otherwise
        # if it carries a "personal" GitHub topic. Personal projects are
        # hidden behind a toggle on the about page.
        personal = ov.key?("personal") ? ov["personal"] : Array(r["topics"]).include?("personal")
        {
          "name" => ov["name"] || r["name"],
          "description" => ov["description"] || r["description"].to_s,
          "github" => r["html_url"],
          # The repo's "Website" field on GitHub (override with `website:`;
          # set `website: false` to hide it).
          "website" => ov.key?("website") ? ov["website"] : r["homepage"].to_s.strip,
          "github_repo" => slug,
          "thumbnail" => ov["thumbnail"],
          "thumbnail_dark" => ov["thumbnail_dark"],
          "tags" => ov["tags"] || tags,
          "personal" => personal,
        }
      end

      Jekyll.logger.info "HighlightedProjects:",
        "loaded #{site.data['highlighted_projects'].size} repos tagged '#{topic}'"
    end

    private

    def production?
      ENV["JEKYLL_ENV"] == "production" || ENV["CI"] == "true"
    end

    def use_cache?
      return false if production?
      return false unless File.exist?(CACHE_FILE)
      (Time.now - File.mtime(CACHE_FILE)) < CACHE_TTL_SECONDS
    end

    def load_cache
      JSON.parse(File.read(CACHE_FILE))
    rescue StandardError
      nil
    end

    def write_cache(repos)
      FileUtils.mkdir_p(CACHE_DIR)
      File.write(CACHE_FILE, JSON.generate(repos))
    end

    def parse_time(value)
      Time.parse(value.to_s).to_i
    rescue StandardError
      0
    end

    def fetch_all_repos(users)
      users.flat_map { |u| fetch_with_retry(u) }
    end

    # Three tries, then give up: fatal for a production build (a partial list
    # would silently drop projects from the live site), a warning locally.
    def fetch_with_retry(user, attempts: 3)
      tries = 0
      begin
        tries += 1
        fetch_user_repos(user)
      rescue StandardError => e
        Jekyll.logger.warn "HighlightedProjects:",
          "fetch failed for #{user} (try #{tries}/#{attempts}): #{e.class}: #{e.message}"
        if tries < attempts
          sleep(production? ? 5 * tries : 1)
          retry
        end
        raise Jekyll::Errors::FatalException, "HighlightedProjects: could not load #{user}'s repos" if production?
        []
      end
    end

    def fetch_user_repos(user)
      results = []
      page = 1
      loop do
        uri = URI("https://api.github.com/users/#{user}/repos" \
                  "?per_page=100&page=#{page}&type=owner&sort=pushed")
        req = Net::HTTP::Get.new(uri)
        req["Accept"] = "application/vnd.github+json"
        req["User-Agent"] = "al-folio-highlighted-projects-plugin"
        token = ENV["GITHUB_TOKEN"]
        req["Authorization"] = "Bearer #{token}" if token && !token.empty?

        res = Net::HTTP.start(uri.hostname, uri.port, use_ssl: true) do |http|
          http.request(req)
        end

        unless res.is_a?(Net::HTTPSuccess)
          raise "GitHub API #{res.code}: #{res.body.to_s[0, 200]}"
        end

        page_repos = JSON.parse(res.body)
        break if page_repos.empty?
        results.concat(page_repos)
        break if page_repos.size < 100
        page += 1
      end
      results
    end
  end
end
