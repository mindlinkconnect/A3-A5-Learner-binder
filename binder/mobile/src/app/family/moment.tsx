// #8 "Share a moment from home": a parent sends a photo of their own child to the child's teacher. It arrives in the
// portfolio as a draft marked from home; the teacher decides whether it stays. Online only; nothing is kept on the phone.
import { ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Capture } from '../../components/Capture';
import { s } from '../../lib/ui';

export default function Moment() {
    const { child, name } = useLocalSearchParams<{ child: string; name: string }>();
    return (
        <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
            <Capture learnerId={child} family={{ name: name ?? 'your child' }} onDone={() => router.back()} />
        </ScrollView>
    );
}
