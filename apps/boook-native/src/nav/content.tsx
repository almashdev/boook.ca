import { HomeScreen } from '../screens/Content/HomeScreen';
import { PageScreen } from '../screens/Content/PageScreen';
import { goto, type Nav } from './router';

// The site's public pages drawn natively. Their links go through the one router (nav/routes.ts).
export const ContentHome = ({ navigation }: { navigation: Nav }) => <HomeScreen go={(h) => goto(navigation, h)} />;
export const ContentPage = ({ route, navigation }: { route: { params: { path: string } }; navigation: Nav }) => <PageScreen path={route.params.path} go={(h) => goto(navigation, h)} />;
