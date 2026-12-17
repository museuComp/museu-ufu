import { Component, inject } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { ButtonDirective } from '@shared/directives/button';
import { RouterLink } from '@angular/router';
import { NavigationService } from '@app/services/navigation.service';

@Component({
	selector: 'app-not-found',
	standalone: true,
	imports: [NgOptimizedImage, ButtonDirective, RouterLink],
	templateUrl: './not-found.component.html',
})
export class NotFoundComponent {
	/** Monta o link da página inicial com o idioma ativo, para não perder o prefixo /:lang. */
	readonly nav = inject(NavigationService);

	back() {
		history.back();
	}
}
