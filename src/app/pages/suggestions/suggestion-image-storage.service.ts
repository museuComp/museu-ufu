import { inject, Injectable } from '@angular/core';
import { Storage } from '@angular/fire/storage';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { deleteObject, getDownloadURL, ref, StorageReference, uploadBytesResumable } from 'firebase/storage';
import { defer, finalize, from, map, Observable, switchMap } from 'rxjs';

/** Gerencia os anexos de sugestões no diretório de cada visitante no Firebase Storage. */
@Injectable({ providedIn: 'root' })
export class SuggestionImageStorageService {
  private readonly storage = inject(Storage);

  /** Cancela a transferência em andamento quando o prazo do envio se esgota. */
  upload(image: File): Observable<StorageReference> {
    return defer(() => this.getUserId()).pipe(
      switchMap(uid => {
        const path = `suggestions/${uid}/${crypto.randomUUID()}`;
        const task = uploadBytesResumable(ref(this.storage, path), image, {
          contentType: image.type,
          contentDisposition: 'attachment',
        });
        return from(Promise.resolve(task)).pipe(
          map(snapshot => snapshot.ref),
          finalize(() => {
            if (task.snapshot.state === 'running') task.cancel();
          }),
        );
      }),
    );
  }

  /** Reutiliza a sessão do Firebase ou cria uma sessão anônima para o anexo. */
  private async getUserId(): Promise<string> {
    const auth = getAuth(this.storage.app);
    await auth.authStateReady();
    const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
    return user.uid;
  }

  /** Obtém o link que acompanha os dados da sugestão no Formspree. */
  getUrl(file: StorageReference): Promise<string> {
    return getDownloadURL(file);
  }

  /** Tenta excluir um anexo que não chegou a ser usado. */
  async remove(file: StorageReference): Promise<void> {
    try {
      await deleteObject(file);
    } catch {
      // A falha na limpeza não deve esconder o erro original do envio.
      console.warn('Não foi possível remover a imagem da sugestão não enviada.');
    }
  }
}
