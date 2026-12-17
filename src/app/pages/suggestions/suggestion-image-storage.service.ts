import { inject, Injectable } from '@angular/core';
import { Storage } from '@angular/fire/storage';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { deleteObject, getDownloadURL, ref, StorageReference, uploadBytes } from 'firebase/storage';

@Injectable({ providedIn: 'root' })
export class SuggestionImageStorage {
  private readonly storage = inject(Storage);

  async upload(image: File): Promise<StorageReference> {
    const auth = getAuth(this.storage.app);
    await auth.authStateReady();
    const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
    const path = `suggestions/${user.uid}/${crypto.randomUUID()}`;
    const result = await uploadBytes(ref(this.storage, path), image, {
      contentType: image.type,
      contentDisposition: 'attachment',
    });
    return result.ref;
  }

  getUrl(file: StorageReference): Promise<string> {
    return getDownloadURL(file);
  }

  async remove(file: StorageReference): Promise<void> {
    try {
      await deleteObject(file);
    } catch {
      // A falha na limpeza não deve esconder o erro original do envio.
      console.warn('Não foi possível remover a imagem da sugestão não enviada.');
    }
  }
}
