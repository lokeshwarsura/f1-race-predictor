from pitwall.ingest import assets, jolpica


def test_refresh_modules_import():
    """The downloader needs the network, but it must at least load."""
    assert callable(jolpica.refresh_all_data)
    assert callable(assets.refresh)
