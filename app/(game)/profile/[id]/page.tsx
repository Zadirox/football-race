import { createElement } from 'react';
import ProfileCabinet from '../ProfileCabinet';

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return createElement(ProfileCabinet, { profileId: id });
}
