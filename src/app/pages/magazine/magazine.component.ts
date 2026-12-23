import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { magazines } from './magazine.mock';

@Component({
  selector: 'app-magazine',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './magazine.component.html',
  styleUrl: './magazine.component.scss'
})
export class MagazineComponent implements OnInit {
  revistas = magazines;
  revistaAtual = 0;
  pdfSeguroUrl!: SafeResourceUrl;
  pdfDownloadUrl = '';
  nomeArquivoAtual = '';

  constructor(private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.atualizarPdf();
  }

  selecionarRevista(index: number): void {
    if (index < 0 || index >= this.revistas.length || index === this.revistaAtual) {
      return;
    }

    this.revistaAtual = index;
    this.atualizarPdf();
  }

  private atualizarPdf(): void {
    const revista = this.revistas[this.revistaAtual];
    this.pdfDownloadUrl = new URL(revista.pdf, document.baseURI).toString();
    this.nomeArquivoAtual = `${revista.titulo}.pdf`;
    this.pdfSeguroUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.pdfDownloadUrl);
  }
}
