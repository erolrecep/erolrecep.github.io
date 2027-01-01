.PHONY: all clean preview

PDF := compression4all_roadmap.pdf
JOB := compression4all_roadmap
PREVIEW_DIR ?= /tmp/c4a_book_preview

all: $(PDF)

$(PDF): main.tex references.bib
	pdflatex -interaction=nonstopmode -jobname=$(JOB) main.tex
	bibtex $(JOB)
	pdflatex -interaction=nonstopmode -jobname=$(JOB) main.tex
	pdflatex -interaction=nonstopmode -jobname=$(JOB) main.tex
	@echo "=== PAGE COUNT CHECK ==="
	@pdfinfo $(PDF) | grep -E "Pages:|Page size:|File size:"

preview: $(PDF)
	rm -rf $(PREVIEW_DIR) && mkdir -p $(PREVIEW_DIR)
	pdftoppm -png -r 110 $(PDF) $(PREVIEW_DIR)/page
	ls -lh $(PREVIEW_DIR)/

clean:
	rm -f *.aux *.bbl *.blg *.fdb_latexmk *.fls *.log *.out *.toc *.synctex.gz
