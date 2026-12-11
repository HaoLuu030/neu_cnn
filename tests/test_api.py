import json, tempfile, unittest
from pathlib import Path
from PIL import Image
from fastapi.testclient import TestClient
from backend.main import create_app

def fixture_model():
    import torch
    return torch.nn.Sequential(torch.nn.Flatten(),torch.nn.Linear(4,2))

class API(unittest.TestCase):
    def test_mock_and_torch(self):
        import torch
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); folder=root/'dataset/test/a';folder.mkdir(parents=True)
            for n in range(6): Image.new('L',(2,2),n).save(folder/f'{n}.png')
            net=fixture_model()
            with torch.no_grad():
                net[1].weight.zero_();net[1].bias.copy_(torch.tensor([2.,0.]))
            torch.save(net.state_dict(),root/'model.pth')
            spec={'mode':'torch','classes':['a','b'],'factory':f'{__name__}:fixture_model','checkpoint':'model.pth','color':'L','size':[2,2]}
            (root/'inspection_config.json').write_text(json.dumps({'dataset':'dataset/test','models':{'baseline':{**spec,'mode':'mock'},'real':spec}}))
            with TestClient(create_app(root)) as c:
                self.assertEqual(c.get('/api/health').json()['sample_count'],6)
                samples=c.get('/api/samples').json();self.assertEqual(len(samples),5);self.assertEqual(len({s['id'] for s in samples}),5)
                self.assertEqual(c.get(samples[0]['url']).status_code,200)
                sid=samples[0]['id']
                self.assertEqual(c.get('/api/health').json()['mode'], 'mock')
                ui = c.post('/api/predict', json={'sample_id':sid,'model':'real'}).json()
                self.assertEqual((ui['sample_id'],ui['mode'],ui['true_class']), (sid,'real','a'))
                mock=c.post('/api/predict',json={'image_id':sid}).json();self.assertEqual(mock['mode'],'mock');self.assertIsNone(mock['correct'])
                real=c.post('/api/predict',json={'image_id':sid,'model':'real'}).json();self.assertEqual(real['predicted_class'],'a');self.assertTrue(real['correct']);self.assertAlmostEqual(real['confidence'],0.880797,places=5)
                self.assertEqual(c.post('/api/predict',json={'image_id':'../bad'}).status_code,404)
if __name__=='__main__': unittest.main()
