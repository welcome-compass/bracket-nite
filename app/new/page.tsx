import type {Metadata} from 'next';
import BracketApp from '../ui';

export const metadata:Metadata={title:'Build a bracket',description:'Name a topic or paste a list, and start a bracket in about a minute.'};
export default function New(){return <BracketApp view="create"/>}
