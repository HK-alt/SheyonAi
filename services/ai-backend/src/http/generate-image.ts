import { handleGenerateImageRequest } from '../images/handle-generate-image-request.ts';
import { handleAuthenticatedRoute } from './authenticated-route.ts';

export async function handleGenerateImage(req: Request): Promise<Response> {
  return handleAuthenticatedRoute(req, handleGenerateImageRequest, 'Image generation failed');
}
