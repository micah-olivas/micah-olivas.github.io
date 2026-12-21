# Liquid filter: the date a PDF was produced, read from its /CreationDate
# (falling back to /ModDate). Lets the CV page say when the CV was last
# updated without anyone editing a date by hand: drop in a new PDF and the
# note follows. Returns nil if the file or date can't be found.
#
#   {{ '/assets/pdf/CV.pdf' | pdf_date | date: '%B %-d, %Y' }}
require 'time'

module Jekyll
  module PdfDateFilter
    def pdf_date(path)
      site = @context.registers[:site]
      file = File.join(site.source, path.to_s.sub(%r{\A/}, ''))
      return nil unless File.file?(file)
      data = File.binread(file)
      m = data.match(/\/CreationDate\s*\(D:(\d{4})(\d{2})?(\d{2})?/) ||
          data.match(/\/ModDate\s*\(D:(\d{4})(\d{2})?(\d{2})?/)
      return nil unless m
      Time.new(m[1].to_i, (m[2] || 1).to_i, (m[3] || 1).to_i)
    rescue StandardError
      nil
    end
  end
end

Liquid::Template.register_filter(Jekyll::PdfDateFilter)
